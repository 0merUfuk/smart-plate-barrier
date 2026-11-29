"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { AccessEvent, Decision, StateSnapshot } from "../lib/api/types";
import {
  ledState,
  nextBarrierPosition,
  RED_LED_FLASH_MS,
  SERVO_TRAVEL_MS,
  toBarrierPosition,
  triggersRedLed,
  type BarrierPosition,
  type LedState,
} from "../lib/barrier-state";
import { Icon } from "./icon";

export type ConnectionStatus = "connecting" | "live" | "offline";

interface DisplayState {
  barrier: BarrierPosition;
  event: AccessEvent | null;
}

interface Barrier3DModelProps {
  /** Dashboard'un tek veri sahibinden gelen son durum (null: henüz okunmadı). */
  snapshot: StateSnapshot | null;
  connection: ConnectionStatus;
}

const OPEN_ANGLE = -Math.PI / 2; // -90° (Dikey yukarı açık, servo 90°)
const CLOSED_ANGLE = 0; // 0° (Yatay kapalı, servo 0°)
const SERVO_SPEED_RAD_PER_S = (Math.PI / 2) / (SERVO_TRAVEL_MS / 1000);

const DECISION_LABELS: Record<Decision, string> = {
  allow: "İZİN VERİLDİ",
  deny: "ERİŞİM REDDİ",
  unreadable: "OKUNAMADI",
  error: "HATA",
};

function previewEvent(decision: Decision, plate: string, confidence: number, reason: string): AccessEvent {
  const now = new Date();
  const requestId = `preview-${now.getTime()}`;
  return {
    id: `preview:${requestId}`, source: "demo", requestId, plate, confidence, decision, reason,
    barrierAction: "none", createdAt: now.toISOString(),
  };
}

function isJSDOM(): boolean {
  return typeof navigator !== "undefined" && navigator.userAgent.includes("jsdom");
}

function createTextTexture(text: string, bgColor: string, textColor: string) {
  if (typeof document === "undefined" || isJSDOM()) return null;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = textColor;
    ctx.font = "bold 60px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 256, 64);
    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
  } catch {
    return null;
  }
}

export function Barrier3DModel({ snapshot, connection }: Barrier3DModelProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);

  // Yerel önizleme (null ise canlı veri gösterilir)
  const [preview, setPreview] = useState<DisplayState | null>(null);
  const [redFlash, setRedFlash] = useState(false);

  const previewRef = useRef<DisplayState | null>(null);
  const lastSeenRequestIdRef = useRef<string | null | undefined>(undefined);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Three.js dinamik referansları
  const armPivotRef = useRef<THREE.Group | null>(null);

  // Animasyon döngüsünün okuduğu hedefler (sahne kurulumundan bağımsız)
  const targetAngleRef = useRef<number>(CLOSED_ANGLE);
  const ledRef = useRef<LedState>({ green: false, red: false });

  const live: DisplayState | null = snapshot
    ? { barrier: toBarrierPosition(snapshot.barrier), event: snapshot.events[0] ?? null }
    : null;
  const view: DisplayState | null = preview ?? live;
  const barrier = view?.barrier ?? null;
  const event = view?.event ?? null;

  useEffect(() => {
    previewRef.current = preview;
  }, [preview]);

  // Kırmızı LED: firmware gibi karar sonrası 3 sn yanar
  const flashRed = useCallback(() => {
    clearTimeout(flashTimerRef.current);
    setRedFlash(true);
    flashTimerRef.current = setTimeout(() => setRedFlash(false), RED_LED_FLASH_MS);
  }, []);

  const stopFlash = useCallback(() => {
    clearTimeout(flashTimerRef.current);
    setRedFlash(false);
  }, []);

  useEffect(() => () => clearTimeout(flashTimerRef.current), []);

  // Kol hedef açısı ve LED durumları
  useEffect(() => {
    targetAngleRef.current = barrier === "open" ? OPEN_ANGLE : CLOSED_ANGLE;
    ledRef.current = ledState(barrier, redFlash);
  }, [barrier, redFlash]);

  // Canlı veride yeni bir ret/okunamadı/hata kaydı gelince kırmızı LED yanar.
  // İlk yüklemedeki eski kayıt LED yakmaz.
  const hasSnapshot = snapshot !== null;
  const latestId = snapshot?.events[0]?.id ?? null;
  const latestDecision = snapshot?.events[0]?.decision ?? null;
  useEffect(() => {
    if (!hasSnapshot) return;
    const seen = lastSeenRequestIdRef.current;
    lastSeenRequestIdRef.current = latestId;
    if (seen !== undefined && latestId !== null && latestId !== seen && latestDecision !== null
        && triggersRedLed(latestDecision) && previewRef.current === null) {
      flashRed();
    }
  }, [hasSnapshot, latestId, latestDecision, flashRed]);

  // Three.js Sahnesi Kurulumu
  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof window === "undefined" || isJSDOM()) return;

    // WebGL destek denetimi
    try {
      const testCanvas = document.createElement("canvas");
      const gl = testCanvas.getContext("webgl") || testCanvas.getContext("experimental-webgl");
      if (!gl) return;
    } catch {
      return;
    }

    const width = container.clientWidth || 800;
    const height = 480;

    // Sahne, Kamera, Renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf1f3f5);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(15, 12, 15);
    camera.lookAt(0, 1.2, 0);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2.05; // Zeminin altına inmeyi engelle
    controls.minDistance = 6;
    controls.maxDistance = 35;
    controls.target.set(0, 1.2, 0);
    controlsRef.current = controls;

    // Işıklandırma
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0xffffff, 1.1);
    sunLight.position.set(16, 24, 12);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 50;
    sunLight.shadow.camera.left = -12;
    sunLight.shadow.camera.right = 12;
    sunLight.shadow.camera.top = 12;
    sunLight.shadow.camera.bottom = -12;
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.4);
    fillLight.position.set(-14, 10, -10);
    scene.add(fillLight);

    // ==========================================
    // 1. ZEMİN VE YOL (Screenshot 2026-11-01 223629)
    // ==========================================
    // Asfalt Yol
    const roadGeo = new THREE.PlaneGeometry(28, 28);
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x33373b, roughness: 0.8 });
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.rotation.x = -Math.PI / 2;
    road.receiveShadow = true;
    scene.add(road);

    // Yol Beyaz Şerit Çizgileri (Kesik Çizgiler)
    for (let z = -10; z <= 10; z += 3.2) {
      const dashGeo = new THREE.PlaneGeometry(0.2, 1.6);
      const dashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const dash = new THREE.Mesh(dashGeo, dashMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(-3.2, 0.02, z);
      scene.add(dash);
    }

    // Yol Yön Oku (Beyaz İleri Oku)
    const arrowStemGeo = new THREE.PlaneGeometry(0.35, 1.4);
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const arrowStem = new THREE.Mesh(arrowStemGeo, whiteMat);
    arrowStem.rotation.x = -Math.PI / 2;
    arrowStem.position.set(-1.8, 0.02, 3.5);
    scene.add(arrowStem);

    const arrowHeadGeo = new THREE.BufferGeometry();
    const vertices = new Float32Array([
      -0.5, 0.02, 2.8,
       0.5, 0.02, 2.8,
       0.0, 0.02, 2.0
    ]);
    arrowHeadGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    const arrowHead = new THREE.Mesh(arrowHeadGeo, whiteMat);
    scene.add(arrowHead);

    // Otopark "P" Alanı
    const pStem = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 1.2), whiteMat);
    pStem.rotation.x = -Math.PI / 2;
    pStem.position.set(4.5, 0.02, -5.5);
    scene.add(pStem);
    const pLoop = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), whiteMat);
    pLoop.rotation.x = -Math.PI / 2;
    pLoop.position.set(4.8, 0.02, -5.8);
    scene.add(pLoop);

    // ==========================================
    // 2. REFÜJ / KALDIRIM PLATFORMU
    // ==========================================
    const sidewalkGroup = new THREE.Group();

    // Beton Zemin
    const curbBaseGeo = new THREE.BoxGeometry(4.6, 0.22, 10.5);
    const curbBaseMat = new THREE.MeshStandardMaterial({ color: 0xdde2e7, roughness: 0.5 });
    const curbBase = new THREE.Mesh(curbBaseGeo, curbBaseMat);
    curbBase.position.set(2.4, 0.11, 0);
    curbBase.receiveShadow = true;
    sidewalkGroup.add(curbBase);

    // Yeşil Çim Alanı
    const lawnGeo = new THREE.BoxGeometry(3.6, 0.05, 4.2);
    const lawnMat = new THREE.MeshStandardMaterial({ color: 0x38a169, roughness: 0.6 });
    const lawn = new THREE.Mesh(lawnGeo, lawnMat);
    lawn.position.set(2.4, 0.23, 2.8);
    sidewalkGroup.add(lawn);

    // Siyah-Beyaz Bordür Taşları (Yol Kenarı)
    for (let i = 0; i < 18; i++) {
      const isBlack = i % 2 === 0;
      const stoneGeo = new THREE.BoxGeometry(0.2, 0.24, 0.55);
      const stoneMat = new THREE.MeshStandardMaterial({ color: isBlack ? 0x1a202c : 0xf8fafc, roughness: 0.4 });
      const stone = new THREE.Mesh(stoneGeo, stoneMat);
      stone.position.set(0.05, 0.12, -4.9 + i * 0.58);
      sidewalkGroup.add(stone);
    }
    scene.add(sidewalkGroup);

    // ==========================================
    // 3. GÜVENLİK KULÜBESİ (Kırmızı Tabelalı)
    // ==========================================
    const cabinGroup = new THREE.Group();

    // Beyaz Kulübe Gövdesi
    const cabinBodyGeo = new THREE.BoxGeometry(2.4, 2.2, 2.2);
    const cabinBodyMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.3 });
    const cabinBody = new THREE.Mesh(cabinBodyGeo, cabinBodyMat);
    cabinBody.position.set(2.4, 1.3, -2.4);
    cabinBody.castShadow = true;
    cabinBody.receiveShadow = true;
    cabinGroup.add(cabinBody);

    // Çatı (Koyu Gri)
    const cabinRoofGeo = new THREE.BoxGeometry(2.6, 0.15, 2.4);
    const cabinRoofMat = new THREE.MeshStandardMaterial({ color: 0x2d3748, roughness: 0.4 });
    const cabinRoof = new THREE.Mesh(cabinRoofGeo, cabinRoofMat);
    cabinRoof.position.set(2.4, 2.45, -2.4);
    cabinRoof.castShadow = true;
    cabinGroup.add(cabinRoof);

    // Cam Pencereler
    const windowMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.1, transparent: true, opacity: 0.7 });
    const frontWindow = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.8), windowMat);
    frontWindow.position.set(1.19, 1.5, -2.4);
    frontWindow.rotation.y = -Math.PI / 2;
    cabinGroup.add(frontWindow);

    // "GÜVENLİK" Kırmızı Tabelası
    const signTex = createTextTexture("GÜVENLİK", "#dc2626", "#ffffff");
    const signMat = signTex
      ? new THREE.MeshBasicMaterial({ map: signTex })
      : new THREE.MeshStandardMaterial({ color: 0xdc2626 });
    const signGeo = new THREE.BoxGeometry(0.08, 0.45, 1.6);
    const signMesh = new THREE.Mesh(signGeo, signMat);
    signMesh.position.set(1.15, 2.65, -2.4);
    cabinGroup.add(signMesh);

    scene.add(cabinGroup);

    // ==========================================
    // 4. BARİYER KABİNİ VE HAREKETLİ KOL
    // ==========================================
    const barrierStandGroup = new THREE.Group();

    // Beyaz Bariyer Kabini
    const standBodyGeo = new THREE.BoxGeometry(1.1, 1.8, 1.0);
    const standBodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
    const standBody = new THREE.Mesh(standBodyGeo, standBodyMat);
    standBody.position.set(0.65, 1.1, -0.6);
    standBody.castShadow = true;
    barrierStandGroup.add(standBody);

    // Kabin Üst Kapağı
    const standCapGeo = new THREE.BoxGeometry(1.18, 0.15, 1.08);
    const standCapMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 });
    const standCap = new THREE.Mesh(standCapGeo, standCapMat);
    standCap.position.set(0.65, 2.05, -0.6);
    barrierStandGroup.add(standCap);

    // Kabin Yanı Siyah Havalandırma / Port
    const sidePortGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.08, 16);
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
    const sidePort = new THREE.Mesh(sidePortGeo, blackMat);
    sidePort.rotation.z = Math.PI / 2;
    sidePort.position.set(0.08, 0.8, -0.6);
    barrierStandGroup.add(sidePort);

    // Sarı-Siyah Uyarı Çizgileri
    const hazardGeo = new THREE.BoxGeometry(0.02, 0.35, 0.6);
    const hazardMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4 });
    const hazard = new THREE.Mesh(hazardGeo, hazardMat);
    hazard.position.set(0.09, 1.4, -0.6);
    barrierStandGroup.add(hazard);

    scene.add(barrierStandGroup);

    // ==========================================
    // HAREKETLİ BARİYER KOLU (KIRMIZI-BEYAZ ŞERİTLİ)
    // ==========================================
    const armPivot = new THREE.Group();
    armPivot.position.set(0.1, 1.7, -0.6); // Dönen mil ekseni

    // Döner Mil Bağlantısı (Beyaz Silindir)
    const pivotPinGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.24, 16);
    const pivotPin = new THREE.Mesh(pivotPinGeo, standBodyMat);
    pivotPin.rotation.x = Math.PI / 2;
    armPivot.add(pivotPin);

    // Kol Gövdesi (Kırmızı ve Beyaz Ardışık 8 Parça)
    const armLength = 5.6;
    const segmentCount = 8;
    const segLen = armLength / segmentCount;

    for (let s = 0; s < segmentCount; s++) {
      const isRed = s % 2 === 0;
      const segGeo = new THREE.CylinderGeometry(0.065, 0.065, segLen, 12);
      const segMat = new THREE.MeshStandardMaterial({
        color: isRed ? 0xef4444 : 0xffffff,
        roughness: 0.3
      });
      const seg = new THREE.Mesh(segGeo, segMat);
      // Kol X ekseni yönünde sola doğru uzanır
      seg.rotation.z = Math.PI / 2;
      seg.position.set(-(s * segLen + segLen / 2), 0, 0);
      seg.castShadow = true;
      armPivot.add(seg);
    }

    // Uç Yuvarlak Kırmızı Başlık
    const tipGeo = new THREE.SphereGeometry(0.08, 12, 12);
    const tipMat = new THREE.MeshStandardMaterial({ color: 0xef4444 });
    const tip = new THREE.Mesh(tipGeo, tipMat);
    tip.position.set(-armLength, 0, 0);
    armPivot.add(tip);

    armPivotRef.current = armPivot;
    scene.add(armPivot);

    // ==========================================
    // 5. YOLUN KARŞISINDAKİ SARI DESTEK ÇATALI
    // ==========================================
    const supportGroup = new THREE.Group();
    supportGroup.position.set(-5.6, 0, -0.6);

    const supportBaseGeo = new THREE.BoxGeometry(0.65, 0.1, 0.65);
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4 });
    const supportBase = new THREE.Mesh(supportBaseGeo, yellowMat);
    supportBase.position.y = 0.05;
    supportGroup.add(supportBase);

    const supportPoleGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.5, 12);
    const supportPole = new THREE.Mesh(supportPoleGeo, blackMat);
    supportPole.position.y = 0.8;
    supportGroup.add(supportPole);

    // U-Çatal (Kolun Oturduğu Yuva)
    const forkGeo = new THREE.BoxGeometry(0.3, 0.25, 0.35);
    const fork = new THREE.Mesh(forkGeo, yellowMat);
    fork.position.y = 1.6;
    supportGroup.add(fork);

    scene.add(supportGroup);

    // ==========================================
    // 6. AKILLI TOTEM (ESP32-CAM + TRAFİK IŞIĞI + HC-SR04)
    // ==========================================
    const totemGroup = new THREE.Group();
    totemGroup.position.set(1.4, 0, 0.9);

    // Beyaz Totem Gövdesi
    const totemBodyGeo = new THREE.BoxGeometry(1.2, 2.6, 1.2);
    const totemBody = new THREE.Mesh(totemBodyGeo, standBodyMat);
    totemBody.position.y = 1.5;
    totemBody.castShadow = true;
    totemGroup.add(totemBody);

    // Totem Üst Başlığı (Koyu Gri Eğimli Şapka)
    const totemRoofGeo = new THREE.BoxGeometry(1.3, 0.18, 1.3);
    const totemRoof = new THREE.Mesh(totemRoofGeo, standCapMat);
    totemRoof.position.y = 2.85;
    totemGroup.add(totemRoof);

    // Kamera Modülü (OV2640 Lens - Öne ve Aşağı Açılı)
    const camGeo = new THREE.CylinderGeometry(0.18, 0.14, 0.4, 16);
    const cam = new THREE.Mesh(camGeo, blackMat);
    cam.rotation.x = -Math.PI / 3;
    cam.position.set(0, 2.6, 0.65);
    totemGroup.add(cam);

    // Trafik Lambası Paneli (Siyah Kutu)
    const lightBoxGeo = new THREE.BoxGeometry(0.35, 0.85, 0.08);
    const lightBox = new THREE.Mesh(lightBoxGeo, blackMat);
    lightBox.position.set(0, 1.6, 0.62);
    totemGroup.add(lightBox);

    // Kırmızı LED (Üst Işık)
    const redLightMat = new THREE.MeshStandardMaterial({
      color: 0xff0000,
      emissive: 0x220000,
      emissiveIntensity: 0.1,
      roughness: 0.2
    });
    const redLight = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), redLightMat);
    redLight.position.set(0, 1.82, 0.66);
    totemGroup.add(redLight);

    const redPoint = new THREE.PointLight(0xff2222, 0.0, 3.5);
    redPoint.position.set(0, 1.82, 0.8);
    totemGroup.add(redPoint);

    // Yeşil LED (Alt Işık)
    const greenLightMat = new THREE.MeshStandardMaterial({
      color: 0x00ff00,
      emissive: 0x002200,
      emissiveIntensity: 0.1,
      roughness: 0.2
    });
    const greenLight = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), greenLightMat);
    greenLight.position.set(0, 1.42, 0.66);
    totemGroup.add(greenLight);

    const greenPoint = new THREE.PointLight(0x22ff44, 0.0, 3.5);
    greenPoint.position.set(0, 1.42, 0.8);
    totemGroup.add(greenPoint);

    // HC-SR04 Ultrasonik Sensör Gözleri (Metalik İki Silindir)
    const sensorMetalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.2 });
    for (const offset of [-0.24, 0.24]) {
      const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.16, 16), sensorMetalMat);
      eye.rotation.x = Math.PI / 2;
      eye.position.set(offset, 0.45, 0.65);
      totemGroup.add(eye);
      // Sensör ızgara merkezi
      const innerMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.17, 16), blackMat);
      innerMesh.rotation.x = Math.PI / 2;
      innerMesh.position.set(offset, 0.45, 0.65);
      totemGroup.add(innerMesh);
    }

    scene.add(totemGroup);

    // Totem Arkası Beyaz Ekipman Kabini
    const equipGeo = new THREE.BoxGeometry(1.6, 1.1, 2.2);
    const equip = new THREE.Mesh(equipGeo, standBodyMat);
    equip.position.set(3.0, 0.75, 1.0);
    equip.castShadow = true;
    scene.add(equip);

    // ==========================================
    // ANİMASYON DÖNGÜSÜ
    // ==========================================
    let animationFrameId: number;
    const clock = new THREE.Clock();

    let appliedLed: LedState | null = null;

    function applyLeds(led: LedState) {
      redLightMat.emissive.setHex(led.red ? 0xff2222 : 0x220000);
      redLightMat.emissiveIntensity = led.red ? 2.5 : 0.1;
      redPoint.intensity = led.red ? 2.0 : 0.0;
      greenLightMat.emissive.setHex(led.green ? 0x22ff44 : 0x002200);
      greenLightMat.emissiveIntensity = led.green ? 2.8 : 0.1;
      greenPoint.intensity = led.green ? 2.5 : 0.0;
      appliedLed = led;
    }

    function animate() {
      animationFrameId = requestAnimationFrame(animate);
      // Sekme arka plandayken büyük sıçramaları sınırla
      const delta = Math.min(clock.getDelta(), 0.1);

      // Kol, servo gibi sabit hızla hedef açıya gider (~500 ms / 90°), kare hızından bağımsız
      const arm = armPivotRef.current;
      if (arm) {
        const diff = targetAngleRef.current - arm.rotation.z;
        const maxStep = SERVO_SPEED_RAD_PER_S * delta;
        arm.rotation.z += Math.max(-maxStep, Math.min(maxStep, diff));
      }

      if (appliedLed !== ledRef.current) applyLeds(ledRef.current);

      controls.update();
      renderer.render(scene, camera);
    }

    animate();

    // Boyut Değişimi Dinleyicisi
    function handleResize() {
      if (!container) return;
      const newWidth = container.clientWidth;
      camera.aspect = newWidth / height;
      camera.updateProjectionMatrix();
      renderer.setSize(newWidth, height);
    }

    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      cancelAnimationFrame(animationFrameId);
      controls.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Yerel önizleme aksiyonları: aynı bariyer kurallarına uyar, API'ye istek atmaz
  function previewBase(current: DisplayState | null): DisplayState {
    return current ?? live ?? { barrier: "closed", event: null };
  }

  function handleTestAllow() {
    stopFlash();
    const base = previewBase(preview);
    setPreview({
      barrier: nextBarrierPosition(base.barrier, "grant"),
      event: previewEvent("allow", "34DMO01", 0.98, "exact_match"),
    });
  }

  function handleTestDeny() {
    const base = previewBase(preview);
    // Ret hareket üretmez: açık bariyer kapanmaz, kapalı bariyer açılmaz
    setPreview({
      barrier: nextBarrierPosition(base.barrier, "no_grant"),
      event: previewEvent("deny", "34XYZ99", 0.93, "not_in_allowlist"),
    });
    flashRed();
  }

  function handleTestClear() {
    const base = previewBase(preview);
    setPreview({ ...base, barrier: nextBarrierPosition(base.barrier, "clear") });
  }

  const handleResetCamera = useCallback(() => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(15, 12, 15);
      controlsRef.current.target.set(0, 1.2, 0);
      controlsRef.current.update();
    }
  }, []);

  const handleSyncWithApi = useCallback(() => {
    stopFlash();
    setPreview(null);
  }, [stopFlash]);

  const barrierLabel = barrier === null ? "Bilinmiyor" : barrier === "open" ? "AÇIK (90°) · alan boşluğu bekleniyor" : "KAPALI (0°)";
  const decisionClass = event === null ? "" : event.decision === "allow" ? "hud-allow" : "hud-deny";
  const connectionLabel = preview !== null
    ? "Yerel önizleme · API verisi gösterilmiyor"
    : connection === "live"
      ? "FastAPI bağlı (canlı)"
      : connection === "connecting"
        ? "API'ye bağlanılıyor"
        : live
          ? "API'ye ulaşılamıyor · son bilinen durum"
          : "API'ye ulaşılamıyor";

  return (
    <div className="model3d-wrapper">
      {/* 3D Görsel Üst Bilgi Rozetleri (HUD) */}
      <div className="model3d-hud">
        <div className="hud-pill" data-testid="hud-barrier">
          <span className={`status-dot ${barrier === "open" ? "dot-open" : "dot-closed"}`} aria-hidden="true" />
          <strong>Bariyer:</strong> {barrierLabel}
        </div>

        <div className="hud-pill" data-testid="hud-plate">
          <strong>Plaka:</strong> {event ? event.plate || "—" : "Kayıt yok"}
          {event && <span className="hud-sub"> (%{Math.round(event.confidence * 100)})</span>}
        </div>

        <div className={`hud-pill ${decisionClass}`} data-testid="hud-decision" role="status" aria-live="polite">
          <strong>Karar:</strong> {event ? DECISION_LABELS[event.decision] : "BEKLEMEDE"}
        </div>

        <div className={`hud-pill api-status-pill ${preview === null && connection === "live" ? "api-live" : "api-waiting"}`} data-testid="hud-connection">
          <Icon name="link" />
          <span>{connectionLabel}</span>
        </div>
      </div>

      {/* Three.js Tuval Alanı */}
      <div ref={containerRef} className="model3d-canvas-container" role="img" aria-label={`3D bariyer maketi. Bariyer: ${barrierLabel}`} />

      {/* Alt Kontrol ve Bilgi Çubuğu */}
      <div className="model3d-control-bar">
        <div className="action-buttons" role="group" aria-label="Yerel önizleme testleri">
          <button type="button" className="test-btn btn-allow" onClick={handleTestAllow}>
            Test: İzin Verildi (Aç)
          </button>
          <button type="button" className="test-btn btn-deny" onClick={handleTestDeny}>
            Test: Erişim Reddi
          </button>
          <button type="button" className="test-btn btn-close" onClick={handleTestClear}>
            Test: Alan Boşaldı (Kapat)
          </button>
        </div>

        <div className="tool-buttons">
          <button type="button" className="tool-btn" onClick={handleResetCamera} title="Kamera Açısını Sıfırla">
            Kamerayı Sıfırla
          </button>
          {preview !== null && (
            <button type="button" className="tool-btn btn-sync" onClick={handleSyncWithApi} title="Canlı API verilerini dinlemeye geri dön">
              Canlı API&apos;ye Dön
            </button>
          )}
        </div>
      </div>

      <div className="model3d-endpoint-note">
        <span className="text-secondary text-caption">
          <strong>Veri kaynağı:</strong> <code>/api/state</code> (dashboard ile ortak) · Fare ile sürükleyerek maketi 360° inceleyebilirsiniz. Test düğmeleri yalnızca yerel önizlemedir; sunucuya veya cihaza komut göndermez.
        </span>
        <span className="text-secondary text-caption">
          Son kayıt: {event ? new Date(event.createdAt).toLocaleTimeString("tr-TR") : "Henüz kayıt yok"}
        </span>
      </div>
    </div>
  );
}
