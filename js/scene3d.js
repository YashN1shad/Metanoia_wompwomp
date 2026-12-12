import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const RACK_SLOTS = [
  { id: 1, x: -7.0, z: -1.6 },
  { id: 2, x: -5.0, z: -1.6 },
  { id: 3, x: -3.0, z: -1.6 },
  { id: 4, x: -1.0, z: -1.6 },
  { id: 5, x: 1.0, z: -1.6 },
  { id: 6, x: 3.0, z: -1.6 },
  { id: 7, x: 5.0, z: -1.6 },
  { id: 8, x: 7.0, z: -1.6 },
];

const STATUS_COLORS = {
  running: { color: 0x10b981, emissive: 0x10b981, intensity: 2.2 },
  queued: { color: 0xf59e0b, emissive: 0xf59e0b, intensity: 2.1 },
  idle: { color: 0x334155, emissive: 0x1e293b, intensity: 0.35 },
};

const SELECTION_HUE = 0x00efc8; // Bluish-green highlight hue

export class DataCenterScene {
  constructor(container, { onSelectServer, onModelStatus }) {
    this.container = container;
    this.onSelectServer = onSelectServer;
    this.onModelStatus = onModelStatus;

    this.racks = new Map();
    this.hitboxes = [];
    this.selectedServerId = 1;
    this.hoveredServerId = null;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pointerDownPos = { x: 0, y: 0 };

    this.clock = new THREE.Clock();
    this.defaultCameraPos = new THREE.Vector3(0, 5.2, 9.2);
    this.defaultTarget = new THREE.Vector3(0, 1.3, -1.2);
    this.cameraGoalPos = null;
    this.cameraGoalTarget = null;

    this.initRenderer();
    this.initScene();
    this.initLighting();
    this.initEnvironment();
    this.loadGlbOrFallback();
    this.bindEvents();
    this.animate();
  }

  initRenderer() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.container.appendChild(this.renderer.domElement);
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070d16);
    this.scene.fog = new THREE.FogExp2(0x070d16, 0.032);

    const aspect = this.container.clientWidth / Math.max(1, this.container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 100);
    this.camera.position.copy(this.defaultCameraPos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.target.copy(this.defaultTarget);
    this.controls.minDistance = 4.5;
    this.controls.maxDistance = 18;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.06;
  }

  initLighting() {
    const hemi = new THREE.HemisphereLight(0xa5f3fc, 0x0f172a, 0.85);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xe0f2fe, 1.4);
    keyLight.position.set(6, 11, 7);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 30;
    keyLight.shadow.camera.left = -9;
    keyLight.shadow.camera.right = 9;
    keyLight.shadow.camera.top = 7;
    keyLight.shadow.camera.bottom = -7;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x2dd4bf, 0.55);
    rimLight.position.set(-7, 5, -6);
    this.scene.add(rimLight);
  }

  initEnvironment() {
    // Raised data center floor
    const floorGeo = new THREE.PlaneGeometry(26, 18);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0b1320,
      roughness: 0.72,
      metalness: 0.2,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(22, 22, 0x1e3a5f, 0x132238);
    grid.position.y = 0.01;
    this.scene.add(grid);

    // Subtle cold-aisle strip in front of the 6 racks
    const aisleGeo = new THREE.PlaneGeometry(12.2, 1.3);
    const aisleMat = new THREE.MeshStandardMaterial({
      color: 0x0d2235,
      emissive: 0x064e3b,
      emissiveIntensity: 0.25,
      roughness: 0.5,
    });
    const aisle = new THREE.Mesh(aisleGeo, aisleMat);
    aisle.rotation.x = -Math.PI / 2;
    aisle.position.set(0, 0.015, 0.2);
    this.scene.add(aisle);
  }

  loadGlbOrFallback() {
    const loader = new GLTFLoader();
    loader.load(
      "./assets/data-center.glb",
      (gltf) => {
        const model = gltf.scene;
        model.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });

        // Normalize GLB scale & center near the 6 rack slots
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxSpan = Math.max(size.x, size.z, 1);
        const scale = 12 / maxSpan;
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale - 1.2);
        this.scene.add(model);

        this.setupRackOverlays({ buildProceduralBody: false });
        this.onModelStatus?.("GLB Loaded: ./assets/data-center.glb");
      },
      undefined,
      () => {
        // Fallback: build crisp low-poly 3D data center racks if GLB is absent
        this.setupRackOverlays({ buildProceduralBody: true });
        this.onModelStatus?.("Procedural 3D Data Center (drop ./assets/data-center.glb to override)");
      }
    );
  }

  setupRackOverlays({ buildProceduralBody }) {
    const rackWidth = 1.35;
    const rackHeight = 2.75;
    const rackDepth = 1.45;

    RACK_SLOTS.forEach((slot) => {
      const group = new THREE.Group();
      group.position.set(slot.x, 0, slot.z);

      if (buildProceduralBody) {
        // Low-poly server cabinet chassis
        const chassisMat = new THREE.MeshStandardMaterial({
          color: 0x162032,
          roughness: 0.45,
          metalness: 0.65,
        });
        const chassis = new THREE.Mesh(
          new THREE.BoxGeometry(rackWidth, rackHeight, rackDepth),
          chassisMat
        );
        chassis.position.y = rackHeight / 2;
        chassis.castShadow = true;
        chassis.receiveShadow = true;
        group.add(chassis);

        // Front blade bays (low-poly horizontal server units)
        const bladeMat = new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          roughness: 0.35,
          metalness: 0.7,
        });
        for (let i = 0; i < 6; i += 1) {
          const blade = new THREE.Mesh(
            new THREE.BoxGeometry(rackWidth * 0.84, 0.28, 0.08),
            bladeMat
          );
          blade.position.set(0, 0.42 + i * 0.38, rackDepth / 2 + 0.02);
          group.add(blade);
        }

        // Top cooling vent cap
        const cap = new THREE.Mesh(
          new THREE.BoxGeometry(rackWidth * 0.9, 0.1, rackDepth * 0.9),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.4 })
        );
        cap.position.y = rackHeight + 0.05;
        group.add(cap);
      }

      // Dynamic emissive status light strip (front + top beacon)
      const statusMat = new THREE.MeshStandardMaterial({
        color: STATUS_COLORS.idle.color,
        emissive: STATUS_COLORS.idle.emissive,
        emissiveIntensity: STATUS_COLORS.idle.intensity,
        roughness: 0.2,
      });

      const frontStrip = new THREE.Mesh(
        new THREE.BoxGeometry(rackWidth * 0.78, 0.1, 0.09),
        statusMat
      );
      frontStrip.position.set(0, rackHeight - 0.18, rackDepth / 2 + 0.04);
      group.add(frontStrip);

      const leftLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, rackHeight * 0.78, 0.07),
        statusMat
      );
      leftLed.position.set(-rackWidth * 0.43, rackHeight * 0.48, rackDepth / 2 + 0.04);
      group.add(leftLed);

      const rightLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, rackHeight * 0.78, 0.07),
        statusMat
      );
      rightLed.position.set(rackWidth * 0.43, rackHeight * 0.48, rackDepth / 2 + 0.04);
      group.add(rightLed);

      // Bluish-green selection aura & wireframe outline
      const auraGeo = new THREE.BoxGeometry(rackWidth + 0.24, rackHeight + 0.24, rackDepth + 0.24);
      const auraMat = new THREE.MeshBasicMaterial({
        color: SELECTION_HUE,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      });
      const auraMesh = new THREE.Mesh(auraGeo, auraMat);
      auraMesh.position.y = rackHeight / 2;
      auraMesh.visible = false;
      group.add(auraMesh);

      const edges = new THREE.EdgesGeometry(auraGeo);
      const outline = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({
          color: SELECTION_HUE,
          transparent: true,
          opacity: 0.92,
        })
      );
      outline.position.y = rackHeight / 2;
      outline.visible = false;
      group.add(outline);

      // Floor halo ring for bluish-green selection hue
      const ringGeo = new THREE.RingGeometry(0.92, 1.16, 32);
      const ringMat = new THREE.MeshBasicMaterial({
        color: SELECTION_HUE,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
      });
      const floorRing = new THREE.Mesh(ringGeo, ringMat);
      floorRing.rotation.x = -Math.PI / 2;
      floorRing.position.y = 0.025;
      floorRing.visible = false;
      group.add(floorRing);

      // Dedicated bluish-green point light on selected rack
      const selectLight = new THREE.PointLight(SELECTION_HUE, 0, 4.8);
      selectLight.position.set(0, rackHeight * 0.65, rackDepth * 0.85);
      group.add(selectLight);

      // Invisible clickable hitbox over the rack
      const hitbox = new THREE.Mesh(
        new THREE.BoxGeometry(rackWidth + 0.2, rackHeight + 0.3, rackDepth + 0.2),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitbox.position.y = rackHeight / 2;
      hitbox.userData.serverId = slot.id;
      group.add(hitbox);
      this.hitboxes.push(hitbox);

      this.scene.add(group);
      this.racks.set(slot.id, {
        id: slot.id,
        group,
        statusMat,
        auraMesh,
        outline,
        floorRing,
        selectLight,
      });
    });

    this.setSelectedServer(this.selectedServerId, { focusCamera: false });
  }

  setSelectedServer(serverId, { focusCamera = false } = {}) {
    this.selectedServerId = serverId;
    this.racks.forEach((rack, id) => {
      const isSelected = id === serverId;
      rack.auraMesh.visible = isSelected;
      rack.outline.visible = isSelected;
      rack.floorRing.visible = isSelected;
      rack.selectLight.intensity = isSelected ? 2.4 : 0;
    });

    if (focusCamera) {
      const targetRack = this.racks.get(serverId);
      if (targetRack) {
        const rx = targetRack.group.position.x;
        const rz = targetRack.group.position.z;
        this.cameraGoalTarget = new THREE.Vector3(rx, 1.35, rz);
        this.cameraGoalPos = new THREE.Vector3(rx * 0.72, 4.1, rz + 6.4);
      }
    }
  }

  resetCamera() {
    this.cameraGoalPos = this.defaultCameraPos.clone();
    this.cameraGoalTarget = this.defaultTarget.clone();
  }

  updateRackStates(serverSnapshots) {
    serverSnapshots.forEach((snap) => {
      const rack = this.racks.get(snap.serverId);
      if (!rack) return;
      const cfg = STATUS_COLORS[snap.status] || STATUS_COLORS.idle;
      rack.statusMat.color.setHex(cfg.color);
      rack.statusMat.emissive.setHex(cfg.emissive);
      rack.statusMat.emissiveIntensity = cfg.intensity;
    });
  }

  bindEvents() {
    const dom = this.renderer.domElement;

    dom.addEventListener("pointerdown", (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      // Stop camera auto-pan if user starts dragging
      this.cameraGoalPos = null;
      this.cameraGoalTarget = null;
    });

    dom.addEventListener("pointermove", (e) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.hitboxes, false);
      this.hoveredServerId = hits.length > 0 ? hits[0].object.userData.serverId : null;
      dom.style.cursor = this.hoveredServerId ? "pointer" : "grab";
    });

    dom.addEventListener("pointerup", (e) => {
      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      if (Math.hypot(dx, dy) > 6) return; // Ignore drag

      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.hitboxes, false);
      if (hits.length > 0) {
        const serverId = hits[0].object.userData.serverId;
        this.setSelectedServer(serverId, { focusCamera: true });
        this.onSelectServer?.(serverId);
      }
    });

    window.addEventListener("resize", () => this.handleResize());
  }

  handleResize() {
    const w = this.container.clientWidth;
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const elapsed = this.clock.getElapsedTime();

    // Subtle pulse on the bluish-green selection aura
    const selectedRack = this.racks.get(this.selectedServerId);
    if (selectedRack) {
      const pulse = 0.14 + Math.sin(elapsed * 3.2) * 0.05;
      selectedRack.auraMesh.material.opacity = pulse;
      selectedRack.floorRing.material.opacity = 0.42 + Math.sin(elapsed * 3.2) * 0.16;
    }

    if (this.cameraGoalPos && this.cameraGoalTarget) {
      this.camera.position.lerp(this.cameraGoalPos, 0.08);
      this.controls.target.lerp(this.cameraGoalTarget, 0.08);
      if (this.camera.position.distanceTo(this.cameraGoalPos) < 0.04) {
        this.cameraGoalPos = null;
        this.cameraGoalTarget = null;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
