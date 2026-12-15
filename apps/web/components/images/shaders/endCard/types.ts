export interface CursorUniformState {
  uvX: number;
  uvY: number;
  velX: number;
  velY: number;
  presence: number;
}

export interface EndCardRenderer {
  resize: (width: number, height: number, dpr: number) => void;
  update: (
    dtSeconds: number,
    sweepTimeSeconds: number,
    envelope: number,
    reducedMotion: boolean,
    cursor: CursorUniformState,
  ) => void;
  render: () => void;
  isLost: () => boolean;
  dispose: () => void;
}

export interface UniformEntry {
  name: string;
  type: number;
  location: WebGLUniformLocation;
}

export interface CompiledProgram {
  program: WebGLProgram;
  uniforms: UniformEntry[];
}
