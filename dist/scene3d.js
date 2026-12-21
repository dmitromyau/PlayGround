/* Procedural Three.js match scene: all geometry is generated locally. */
class StadiumScene {
  constructor(canvas) {
    const T = window.THREE;
    if (!T) throw new Error('Three.js failed to load. Check the connection and reload.');
    this.T = T;
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.scene = new T.Scene();
    this.scene.background = new T.Color('#96b5bc');
    this.scene.fog = new T.Fog('#809c99', 38, 90);
    this.camera = new T.PerspectiveCamera(48, 1, .1, 150);
    this.camera.position.set(0, 4.6, 14);
    this.camera.lookAt(0, 2.3, -8);
    this.clock = new T.Clock();
    this.keeper = this.makePlayer('#c9ee3d', '#263a32', true);
    this.keeper.position.set(0, 0, -.62);
    this.scene.add(this.keeper);
    this.shooter = this.makePlayer('#b64738', '#202b26', false);
    this.shooter.position.set(0, 0, -9.4);
    this.scene.add(this.shooter);
    this.ball = this.makeBall();
    this.scene.add(this.ball);
    this.ball.visible = false;
    this.buildStadium();
    this.addLights();
    this.resize(1, 1, 1);
  }
  mat(color, roughness = .78, extra = {}) {
    return new this.T.MeshStandardMaterial({ color, roughness, ...extra });
  }
  mesh(geometry, material, parent, x = 0, y = 0, z = 0) {
    const object = new this.T.Mesh(geometry, material);
    object.position.set(x, y, z);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
  }
  addLights() {
    const T = this.T;
    this.scene.add(new T.HemisphereLight('#d8efff', '#263c25', 2.1));
    const sun = new T.DirectionalLight('#fff1d2', 3.2);
    sun.position.set(-11, 18, 8); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -18; sun.shadow.camera.right = 18;
    sun.shadow.camera.top = 18; sun.shadow.camera.bottom = -8;
    sun.shadow.bias = -.00035;
    this.scene.add(sun);
    [[-16, 12, -14], [16, 12, -14], [-19, 9, 3], [19, 9, 3]].forEach(([x, y, z]) => {
      const light = new T.PointLight('#edf4d8', 105, 34, 2);
      light.position.set(x, y, z); this.scene.add(light);
    });
  }
  buildStadium() {
    const T = this.T;
    const grass = this.mat('#386b38', .95);
    this.mesh(new T.PlaneGeometry(90, 100), grass, this.scene, 0, -.06, -29).rotation.x = -Math.PI / 2;
    // Alternating, freshly mown bands recede toward midfield.
    for (let i = 0; i < 10; i++) {
      const strip = this.mesh(new T.PlaneGeometry(90, 5), this.mat(i % 2 ? '#3d753d' : '#356637', 1), this.scene, 0, -.045, -2 - i * 5.2);
      strip.rotation.x = -Math.PI / 2;
    }
    const lineMat = new T.MeshStandardMaterial({ color: '#edf1d9', roughness: .8, transparent: true, opacity: .76 });
    this.pitchLine(0, 0, -1.6, 90, .045, lineMat);
    this.pitchLine(0, 0, -18, 30, .04, lineMat);
    this.pitchLine(0, 0, -18, .04, 25, lineMat, true);
    this.pitchLine(-6.1, 0, -1, .04, 13, lineMat, true);
    this.pitchLine(6.1, 0, -1, .04, 13, lineMat, true);
    this.pitchLine(0, 0, -7.5, 12.2, .035, lineMat);
    this.pitchLine(-12.2, 0, -7.5, .035, 12, lineMat, true);
    this.pitchLine(12.2, 0, -7.5, .035, 12, lineMat, true);
    this.arc(0, -.02, -14.2, 3.2, lineMat);
    this.circleMark(0, .03, -6.8, .075, '#f2f1d8');
    this.makeGoal();
    this.makeCrowd();
    this.makeFloodlights();
    this.makeStands();
    this.makeScoreboard();
  }
  pitchLine(x, y, z, width, length, material, vertical = false) {
    const line = this.mesh(new this.T.PlaneGeometry(width, length), material, this.scene, x, y, z);
    line.rotation.x = -Math.PI / 2;
    if (vertical) line.rotation.z = Math.PI / 2;
    return line;
  }
  arc(x, y, z, radius, material) {
    const T = this.T;
    const curve = new T.EllipseCurve(x, z, radius, radius, 0, Math.PI * 2, false, 0);
    const points = curve.getPoints(80).map(p => new T.Vector3(p.x, y, p.y));
    const line = new T.Line(new T.BufferGeometry().setFromPoints(points), material);
    this.scene.add(line);
  }
  circleMark(x, y, z, radius, color) {
    this.mesh(new this.T.CircleGeometry(radius, 16), this.mat(color, .9), this.scene, x, y, z).rotation.x = -Math.PI / 2;
  }
  makeGoal() {
    const T = this.T, white = this.mat('#f5f4e9', .28, { metalness: .18 });
    const post = (x, y, z, h) => this.mesh(new T.CylinderGeometry(.085, .105, h, 14), white, this.scene, x, y, z);
    const left = -6.05, right = 6.05, top = 4.15, frameZ = .9;
    post(left, top / 2, frameZ, top); post(right, top / 2, frameZ, top);
    const bar = this.mesh(new T.CylinderGeometry(.085, .085, right - left + .12, 14), white, this.scene, 0, top, frameZ);
    bar.rotation.z = Math.PI / 2;
    // Three-dimensional, tensioned net with visible mesh and rear depth.
    const net = new T.Group(); this.scene.add(net);
    const netMat = new T.LineBasicMaterial({ color: '#e9eee1', transparent: true, opacity: .24 });
    const backZ = 4.15;
    for (let i = 0; i <= 20; i++) {
      const x = left + (right - left) * i / 20;
      const v = new T.BufferGeometry().setFromPoints([new T.Vector3(x, .05, frameZ), new T.Vector3(x * .94, top, frameZ), new T.Vector3(x * .94, top, backZ), new T.Vector3(x * .94, .05, backZ)]);
      net.add(new T.Line(v, netMat));
    }
    for (let i = 0; i <= 12; i++) {
      const y = .05 + (top - .05) * i / 12;
      const v = new T.BufferGeometry().setFromPoints([new T.Vector3(left, y, frameZ), new T.Vector3(right, y, frameZ), new T.Vector3(right * .94, y, backZ), new T.Vector3(left * .94, y, backZ)]);
      net.add(new T.Line(v, netMat));
    }
    // Rear goal frame and braces add real depth to the net.
    const braceMat = this.mat('#d9ddd0', .38);
    for (const x of [-5.7, 5.7]) {
      const brace = this.mesh(new T.CylinderGeometry(.035, .035, 4.15, 8), braceMat, this.scene, x, 2.08, 4.15);
      this.mesh(new T.CylinderGeometry(.035, .035, 11.4, 8), braceMat, this.scene, 0, 4.12, 2.55).rotation.z = Math.PI / 2;
      brace.castShadow = false;
    }
  }
  makeCrowd() {
    const T = this.T, palette = ['#d9d3bb', '#c4bca1', '#c4523c', '#d2bd62', '#669a8b', '#e3e1d3', '#3b504a', '#8e4745'];
    const geometry = new T.BoxGeometry(.14, .19, .12);
    const seats = palette.map(c => this.mat(c, .88));
    // Hundreds of tiny supporters in the end stand, randomized but stable.
    for (let row = 0; row < 8; row++) {
      const z = -25 + row * .68, y = 5.3 + row * .26;
      for (let i = 0; i < 130; i++) {
        const x = -17 + i * (34 / 129) + (Math.sin(i * 19 + row * 11) * .12);
        if (Math.abs(x) < 6.5 && row < 2) continue;
        const person = new T.Mesh(geometry, seats[(i * 13 + row * 7) % seats.length]);
        person.position.set(x, y + Math.sin(i * 8 + row) * .08, z);
        person.rotation.y = Math.sin(i + row) * .1;
        person.castShadow = false; this.scene.add(person);
      }
    }
  }
  makeStands() {
    const T = this.T;
    const stand = this.mesh(new T.BoxGeometry(42, 3.6, 5.4), this.mat('#253632', .91), this.scene, 0, 4.4, -26.6);
    stand.castShadow = false;
    for (let i = 0; i < 7; i++) {
      const led = this.mesh(new T.BoxGeometry(42, .035, .06), this.mat(i % 2 ? '#819177' : '#c3c6a9', .6, { emissive: '#354433', emissiveIntensity: .2 }), this.scene, 0, 6.3 + i * .29, -23.85);
      led.castShadow = false;
    }
    const roof = this.mesh(new T.BoxGeometry(44, .45, 8), this.mat('#192a28', .64, { metalness: .24 }), this.scene, 0, 9.7, -27);
    roof.castShadow = true;
    for (const x of [-19, 19]) this.mesh(new T.BoxGeometry(.3, 10, .45), this.mat('#394744', .48, { metalness: .35 }), this.scene, x, 5, -24);
  }
  makeFloodlights() {
    const T = this.T, metal = this.mat('#46524b', .42, { metalness: .58 });
    for (const x of [-19, 19]) {
      const pole = this.mesh(new T.CylinderGeometry(.09, .2, 14, 10), metal, this.scene, x, 7, -14);
      pole.castShadow = false;
      const bank = this.mesh(new T.BoxGeometry(2.5, .4, .45), this.mat('#dee8d4', .24, { emissive: '#c4ddb1', emissiveIntensity: 1.1 }), this.scene, x, 14, -14);
      bank.castShadow = false;
    }
  }
  makeScoreboard() {
    const T = this.T;
    const board = this.mesh(new T.BoxGeometry(6.8, 2.2, .25), this.mat('#101b1a', .32, { emissive: '#0a1714', emissiveIntensity: .5 }), this.scene, 0, 8.3, -23.3);
    board.castShadow = false;
    const bar = this.mesh(new T.BoxGeometry(4.7, .07, .04), this.mat('#d7ff3f', .38, { emissive: '#9fc92f', emissiveIntensity: .85 }), this.scene, 0, 8.3, -23.12);
    bar.castShadow = false;
  }
  makeBall() {
    const T = this.T, group = new T.Group();
    const shell = new T.Mesh(new T.SphereGeometry(.24, 28, 20), this.mat('#f1f0e5', .32));
    shell.castShadow = true; group.add(shell);
    const panel = this.mat('#26312a', .55);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5;
      const patch = new T.Mesh(new T.CircleGeometry(.066, 6), panel);
      patch.position.set(Math.cos(a) * .14, Math.sin(a) * .14, .205);
      patch.lookAt(new T.Vector3(patch.position.x * 2, patch.position.y * 2, 1));
      group.add(patch);
    }
    const seam = new T.Mesh(new T.TorusGeometry(.166, .006, 4, 32), this.mat('#9c9e91', .65));
    seam.position.z = .165; group.add(seam);
    return group;
  }
  makePlayer(kit, shorts, keeper) {
    const T = this.T, group = new T.Group();
    const limb = (radius, length, material, x, y, z) => {
      const part = new T.Group(); part.position.set(x, y, z); group.add(part);
      const shaft = this.mesh(new T.CylinderGeometry(radius, radius, length, 8), material, part, 0, 0, 0);
      for (const end of [-1, 1]) this.mesh(new T.SphereGeometry(radius, 8, 6), material, part, 0, end * length / 2, 0);
      return shaft;
    };
    const body = limb(.42, 1.55, this.mat(kit, .68), 0, 1.55, 0);
    body.scale.set(.82, 1, .82);
    this.mesh(new T.SphereGeometry(.34, 18, 12), this.mat('#9e714d', .82), group, 0, 2.72, 0);
    limb(.18, .65, this.mat(shorts, .82), -.28, .58, 0).rotation.z = .08;
    limb(.18, .65, this.mat(shorts, .82), .28, .58, 0).rotation.z = -.08;
    this.leftArm = limb(.14, .72, this.mat(kit, .7), -.62, 1.65, 0);
    this.rightArm = limb(.14, .72, this.mat(kit, .7), .62, 1.65, 0);
    this.leftArm.rotation.z = -.18; this.rightArm.rotation.z = .18;
    if (keeper) {
      this.mesh(new T.BoxGeometry(.78, .07, .32), this.mat('#7da8a0', .5), group, 0, 1.98, .36);
      this.leftArm.rotation.z = -.55; this.rightArm.rotation.z = .55;
    }
    group.userData.baseY = 0;
    return group;
  }
  resize(width, height, dpr) {
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
    const narrow = this.camera.aspect < .72;
    this.camera.position.set(0, narrow ? 5.15 : 4.6, narrow ? 16.5 : 14);
    this.camera.lookAt(0, narrow ? 2.1 : 2.3, -8);
  }
  render(now, state) {
    const T = this.T, t = now * .001;
    const idle = state.phase === 'idle' ? Math.sin(t * 1.8) * .018 : 0;
    this.keeper.position.y = idle;
    if (state.dive) {
      const elapsed = Math.min((now - state.dive.started) / 650, 1);
      const ease = 1 - Math.pow(1 - elapsed, 3);
      if (state.dive.action === 'rush') {
        this.keeper.position.z = -.62 - ease * 3.9;
        this.keeper.position.x = 0;
        this.keeper.rotation.x = ease * -.12;
      } else {
        this.keeper.position.x = state.keeperX * ease;
        this.keeper.position.z = -.62;
        this.keeper.rotation.z = state.dive.action === 'left' ? ease * .72 : state.dive.action === 'right' ? ease * -.72 : 0;
        this.keeper.rotation.x = state.dive.vertical ? -ease * .32 : 0;
      }
    } else if (state.phase === 'result') {
      this.keeper.rotation.z *= .86; this.keeper.rotation.x *= .86; this.keeper.position.z += (-.62 - this.keeper.position.z) * .12;
      this.keeper.position.x += (0 - this.keeper.position.x) * .12;
    } else {
      this.keeper.position.x += (state.keeperX - this.keeper.position.x) * .08;
      this.keeper.position.z += (-.62 - this.keeper.position.z) * .08;
      this.keeper.rotation.z *= .82; this.keeper.rotation.x *= .82;
    }
    if (state.phase === 'flight' && state.ball) {
      this.ball.visible = true;
      const p = Math.max(0, Math.min(1, (now - state.shotStart) / state.shotDuration));
      const lane = state.target ? state.target.lane : 0;
      const height = state.target ? state.target.height : 0;
      const endX = lane * 4.65;
      const endY = height === 1 ? 3.15 : height === -1 ? .48 : 1.45;
      this.ball.position.set(.48 + (endX - .48) * p, .62 + (endY - .62) * p + Math.sin(p * Math.PI) * .18, -9.4 + (1.15 - (-9.4)) * p);
      this.ball.rotation.z += .055; this.ball.rotation.x += .035;
    } else if (state.phase === 'result') {
      const dive = state.dive;
      if (dive && dive.saved) {
        this.ball.position.x += (this.keeper.position.x + (dive.action === 'left' ? -1.3 : dive.action === 'right' ? 1.3 : 0) - this.ball.position.x) * .08;
      } else {
        this.ball.position.z += (1.15 - this.ball.position.z) * .16;
      }
    } else {
      this.ball.visible = false;
      this.ball.position.set(.48, .62, -9.4);
    }
    this.shooter.position.z = state.phase === 'flight' ? -9.4 : -9.7;
    this.shooter.rotation.y = Math.sin(t * 2) * .03;
    this.renderer.render(this.scene, this.camera);
  }
}
