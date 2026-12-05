export interface SpringConfig {
  stiffness: number;
  damping: number;
  mass: number;
}

const MAX_SUBSTEP = 1 / 240;
const REST_DELTA = 0.005;
const REST_SPEED = 0.05;

export class Spring {
  value: number;
  target: number;
  private velocity = 0;

  constructor(
    private readonly config: SpringConfig,
    initial = 0,
  ) {
    this.value = initial;
    this.target = initial;
  }

  get isResting() {
    return this.velocity === 0 && this.value === this.target;
  }

  snap(value = this.target) {
    this.value = value;
    this.target = value;
    this.velocity = 0;
  }

  step(seconds: number) {
    const { stiffness, damping, mass } = this.config;
    const substeps = Math.ceil(seconds / MAX_SUBSTEP);
    const dt = seconds / substeps;

    for (let i = 0; i < substeps; i++) {
      const force = stiffness * (this.target - this.value) - damping * this.velocity;
      this.velocity += (force / mass) * dt;
      this.value += this.velocity * dt;
    }

    if (Math.abs(this.velocity) < REST_SPEED && Math.abs(this.target - this.value) < REST_DELTA) {
      this.snap();
    }
  }
}
