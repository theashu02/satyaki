import { BlurFramebuffer } from "./blurFramebuffer";
import { END_CARD_PARAMS } from "./constants";
import {
  BLUR_FRAGMENT_SHADER_SOURCE,
  END_CARD_FRAGMENT_SHADER_SOURCE,
  VERTEX_SHADER_SOURCE,
} from "./shaders";
import type {
  CompiledProgram,
  CursorUniformState,
  EndCardRenderer,
  UniformEntry,
} from "./types";

export class EndCardWebGL2Renderer implements EndCardRenderer {
  private pixelWidth = 1;
  private pixelHeight = 1;
  private readonly vao: WebGLVertexArrayObject;
  private readonly posBuffer: WebGLBuffer;
  private readonly uvBuffer: WebGLBuffer;
  private readonly blankTexture: WebGLTexture;
  private readonly sourceTexture: WebGLTexture;
  private readonly blurFboA: BlurFramebuffer;
  private readonly blurFboB: BlurFramebuffer;
  private readonly blurProgram: CompiledProgram;
  private readonly mainProgram: CompiledProgram;
  private readonly uniforms: Record<string, number | number[] | WebGLTexture>;
  private readonly blurUniforms: Record<
    string,
    number | number[] | WebGLTexture
  >;
  private readonly waveDirState: [number, number, number] = [0, 0, 0];
  private readonly turbState: [number, number, number] = [0, 0, 0];
  private readonly cursorUvState: [number, number] = [0.5, 0.4];
  private readonly cursorVelState: [number, number] = [0, 0];

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly gl: WebGL2RenderingContext,
    sourceCanvas: HTMLCanvasElement,
  ) {
    const extFloat = gl.getExtension("EXT_color_buffer_float");
    const extHalf = gl.getExtension("EXT_color_buffer_half_float");
    gl.getExtension("OES_texture_half_float_linear");
    const preferHalfFloat = Boolean(extFloat || extHalf);

    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.clearColor(0, 0, 0, 0);

    const vao = gl.createVertexArray();
    const posBuffer = gl.createBuffer();
    const uvBuffer = gl.createBuffer();
    if (!vao || !posBuffer || !uvBuffer) {
      if (vao) gl.deleteVertexArray(vao);
      if (posBuffer) gl.deleteBuffer(posBuffer);
      if (uvBuffer) gl.deleteBuffer(uvBuffer);
      throw new Error("Failed to allocate WebGL2 quad geometry");
    }

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]),
      gl.STATIC_DRAW,
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]),
      gl.STATIC_DRAW,
    );
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    this.vao = vao;
    this.posBuffer = posBuffer;
    this.uvBuffer = uvBuffer;

    const blankTexture = gl.createTexture();
    const sourceTexture = gl.createTexture();
    if (!blankTexture || !sourceTexture) {
      if (blankTexture) gl.deleteTexture(blankTexture);
      if (sourceTexture) gl.deleteTexture(sourceTexture);
      throw new Error("Failed to create WebGL2 textures");
    }

    gl.bindTexture(gl.TEXTURE_2D, blankTexture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([0, 0, 0, 0]),
    );
    this.configureLinearClamp(blankTexture);

    gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      sourceCanvas,
    );
    this.configureLinearClamp(sourceTexture);
    gl.bindTexture(gl.TEXTURE_2D, null);

    this.blankTexture = blankTexture;
    this.sourceTexture = sourceTexture;
    this.blurFboA = new BlurFramebuffer(gl, preferHalfFloat);
    this.blurFboB = new BlurFramebuffer(gl, preferHalfFloat);
    this.blurProgram = this.buildProgram(BLUR_FRAGMENT_SHADER_SOURCE);
    this.mainProgram = this.buildProgram(END_CARD_FRAGMENT_SHADER_SOURCE);

    this.blurUniforms = {
      u_texture: sourceTexture,
      u_direction: [1, 0],
      u_blurRadius: END_CARD_PARAMS.blurRadius,
      u_resolution: [512, 512],
    };

    const lumaTexture = this.computeBlurredLumaTexture();

    this.uniforms = {
      u_canvasWidth: 1,
      u_canvasHeight: 1,
      u_trueOpacity: END_CARD_PARAMS.trueOpacity,
      u_imageTexture: sourceTexture,
      u_lumaImageTexture: lumaTexture,
      u_imageProgress: END_CARD_PARAMS.imageProgress,
      u_imageAspect: sourceCanvas.width / sourceCanvas.height,
      u_lumaWarp: END_CARD_PARAMS.lumaWarp,
      u_softEdgeDiffusion: END_CARD_PARAMS.softEdgeDiffusion,
      u_timer: 0,
      u_gradientOpacity: END_CARD_PARAMS.gradientOpacity,
      u_gradientBlendMode: END_CARD_PARAMS.gradientBlendMode,
      u_dodgeBurn: END_CARD_PARAMS.dodgeBurn,
      u_lumaDesaturate: END_CARD_PARAMS.lumaDesaturate,
      u_curvesContrast: END_CARD_PARAMS.curvesContrast,
      u_levelsSweepSpeed: END_CARD_PARAMS.levelsSweepSpeed,
      u_sweepPeriod: END_CARD_PARAMS.sweepPeriod,
      u_sweepActiveStart: 0,
      u_sweepActiveLength: 8,
      u_sweepEasing: END_CARD_PARAMS.sweepEasing,
      u_scanStartLuma: END_CARD_PARAMS.scanStartLuma,
      u_scanEndLuma: END_CARD_PARAMS.scanEndLuma,
      u_scanBandWidth: END_CARD_PARAMS.scanBandWidth,
      u_outsideParticlesVisibility: END_CARD_PARAMS.outsideParticlesVisibility,
      u_outsideDotSize: END_CARD_PARAMS.outsideDotSize,
      u_outsideDotSizeRandom: END_CARD_PARAMS.outsideDotSizeRandom,
      u_outsideDotSpacing: END_CARD_PARAMS.outsideDotSpacing,
      u_edgeRadius: END_CARD_PARAMS.edgeRadius,
      u_rotationAngle: END_CARD_PARAMS.rotationAngle,
      u_dispForce: END_CARD_PARAMS.dispForce,
      u_visibleWaveAffect: END_CARD_PARAMS.visibleWaveAffect,
      u_particleColor: [...END_CARD_PARAMS.particleColor],
      u_particleBoost: END_CARD_PARAMS.particleBoost,
      u_particleBlendMode: END_CARD_PARAMS.particleBlendMode,
      u_particleRgbShift: END_CARD_PARAMS.particleRgbShift,
      u_particleRgbAngle: END_CARD_PARAMS.particleRgbAngle,
      u_particleRgbOpacity: END_CARD_PARAMS.particleRgbOpacity,
      u_particleLumaSmoothMin: END_CARD_PARAMS.particleLumaSmoothMin,
      u_particleLumaSmoothMax: END_CARD_PARAMS.particleLumaSmoothMax,
      u_uvSpace: END_CARD_PARAMS.uvSpace,
      u_turbSmoothMin: END_CARD_PARAMS.turbSmoothMin,
      u_turbSmoothMax: END_CARD_PARAMS.turbSmoothMax,
      u_turbContrast: END_CARD_PARAMS.turbContrast,
      u_accumulatedTurbulence: this.turbState,
      u_visibleWaveFrequency: END_CARD_PARAMS.visibleWaveFrequency,
      u_visibleWaveDirection: this.waveDirState,
      u_noise3DSmoothMin: END_CARD_PARAMS.noise3DSmoothMin,
      u_noise3DSmoothMax: END_CARD_PARAMS.noise3DSmoothMax,
      u_noise3DContrast: END_CARD_PARAMS.noise3DContrast,
      u_imageWave: 0,
      u_waveTime: 0,
      u_cursorUv: this.cursorUvState,
      u_cursorVel: this.cursorVelState,
      u_cursorPresence: 0,
      u_cursorLightColor: [0.89, 0.94, 1],
      u_cursorShadeColor: [0.06, 0.09, 0.18],
    };
  }

  private configureLinearClamp(tex: WebGLTexture) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private compileShader(type: number, source: string): WebGLShader {
    const { gl } = this;
    const shader = gl.createShader(type);
    if (!shader) throw new Error("Failed to create shader");
    gl.shaderSource(shader, source.trimStart());
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(`Shader compilation failed: ${log ?? "unknown"}`);
    }
    return shader;
  }

  private buildProgram(fragmentSource: string): CompiledProgram {
    const { gl } = this;
    const vs = this.compileShader(gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fragmentSource);
    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      throw new Error("Failed to create WebGL2 program");
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.bindAttribLocation(program, 0, "position");
    gl.bindAttribLocation(program, 1, "uv");
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error(`Program link failed: ${log ?? "unknown"}`);
    }

    const uniforms: UniformEntry[] = [];
    const activeCount = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    const count = typeof activeCount === "number" ? activeCount : 0;
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(program, i);
      if (!info) continue;
      const name = info.name.replace(/\[0\]$/, "");
      const location = gl.getUniformLocation(program, name);
      if (location) {
        uniforms.push({ name, type: info.type, location });
      }
    }

    return { program, uniforms };
  }

  private computeBlurredLumaTexture(): WebGLTexture {
    const { gl } = this;
    const radius = END_CARD_PARAMS.blurRadius;
    if (radius <= 0.001) return this.sourceTexture;

    const passes = Math.max(1, Math.min(8, Math.ceil(radius / 5)));
    const passRadius = Math.max(1, radius / Math.sqrt(passes));
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, 512, 512);
    this.blurUniforms.u_blurRadius = passRadius;

    for (let i = 0; i < passes; i++) {
      this.blurUniforms.u_texture =
        i === 0 ? this.sourceTexture : this.blurFboB.texture;
      this.blurUniforms.u_direction = [1, 0];
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.blurFboA.framebuffer);
      this.drawProgram(this.blurProgram, this.blurUniforms);

      this.blurUniforms.u_texture = this.blurFboA.texture;
      this.blurUniforms.u_direction = [0, 1];
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.blurFboB.framebuffer);
      this.drawProgram(this.blurProgram, this.blurUniforms);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return this.blurFboB.texture;
  }

  private drawProgram(
    compiled: CompiledProgram,
    uniformMap: Record<string, number | number[] | WebGLTexture>,
  ) {
    const { gl } = this;
    gl.useProgram(compiled.program);
    let texUnit = 0;

    for (const { name, type, location } of compiled.uniforms) {
      const value = uniformMap[name];
      if (type === gl.SAMPLER_2D) {
        gl.activeTexture(gl.TEXTURE0 + texUnit);
        gl.bindTexture(
          gl.TEXTURE_2D,
          value instanceof WebGLTexture ? value : this.blankTexture,
        );
        gl.uniform1i(location, texUnit);
        texUnit++;
      } else if (type === gl.FLOAT) {
        gl.uniform1f(location, typeof value === "number" ? value : 0);
      } else if (type === gl.FLOAT_VEC2) {
        const arr = Array.isArray(value) ? value : [0, 0];
        gl.uniform2f(location, arr[0] ?? 0, arr[1] ?? 0);
      } else if (type === gl.FLOAT_VEC3) {
        const arr = Array.isArray(value) ? value : [0, 0, 0];
        gl.uniform3f(location, arr[0] ?? 0, arr[1] ?? 0, arr[2] ?? 0);
      }
    }

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }

  resize(width: number, height: number, dpr: number) {
    if (width <= 0 || height <= 0 || this.gl.isContextLost()) return;
    this.uniforms.u_canvasWidth = width;
    this.uniforms.u_canvasHeight = height;
    this.pixelWidth = Math.max(1, Math.round(width * dpr));
    this.pixelHeight = Math.max(1, Math.round(height * dpr));
    if (
      this.canvas.width !== this.pixelWidth ||
      this.canvas.height !== this.pixelHeight
    ) {
      this.canvas.width = this.pixelWidth;
      this.canvas.height = this.pixelHeight;
    }
    this.gl.viewport(0, 0, this.pixelWidth, this.pixelHeight);
  }

  update(
    dtSeconds: number,
    sweepTimeSeconds: number,
    envelope: number,
    reducedMotion: boolean,
    cursor: CursorUniformState,
  ) {
    if (this.gl.isContextLost()) return;

    this.uniforms.u_gradientOpacity =
      END_CARD_PARAMS.gradientOpacity * envelope;
    this.uniforms.u_outsideParticlesVisibility =
      END_CARD_PARAMS.outsideParticlesVisibility * envelope;
    this.uniforms.u_lumaWarp = END_CARD_PARAMS.lumaWarp * envelope;

    this.cursorUvState[0] = cursor.uvX;
    this.cursorUvState[1] = cursor.uvY;
    this.cursorVelState[0] = cursor.velX;
    this.cursorVelState[1] = cursor.velY;
    this.uniforms.u_cursorPresence = cursor.presence;

    if (reducedMotion) {
      this.uniforms.u_sweepPeriod = 8;
      this.uniforms.u_levelsSweepSpeed = 1;
      this.uniforms.u_sweepActiveStart = (0.7 / 5) * 8;
      this.uniforms.u_sweepActiveLength = 6.88;
      this.uniforms.u_scanStartLuma = END_CARD_PARAMS.scanStartLuma;
      this.uniforms.u_scanEndLuma = END_CARD_PARAMS.scanEndLuma;
      this.uniforms.u_timer = 2.5;
      this.uniforms.u_imageWave = 0;
      return;
    }

    const dt = Math.min(Math.max(0, dtSeconds), 0.1);
    this.waveDirState[0] +=
      dt * END_CARD_PARAMS.waveDir[0] * END_CARD_PARAMS.waveSpeed * 5;
    this.waveDirState[1] +=
      dt * END_CARD_PARAMS.waveDir[1] * END_CARD_PARAMS.waveSpeed * 5;
    this.waveDirState[2] +=
      dt * END_CARD_PARAMS.waveDir[2] * END_CARD_PARAMS.waveSpeed * 5;

    this.turbState[0] +=
      dt * END_CARD_PARAMS.turbDir[0] * END_CARD_PARAMS.turbSpeed * 3;
    this.turbState[1] +=
      dt * END_CARD_PARAMS.turbDir[1] * END_CARD_PARAMS.turbSpeed * 3;
    this.turbState[2] +=
      dt * END_CARD_PARAMS.turbDir[2] * END_CARD_PARAMS.turbSpeed * 3;

    const over =
      ((END_CARD_PARAMS.scanEndLuma - END_CARD_PARAMS.scanStartLuma) * 0.08) /
      0.84;
    this.uniforms.u_sweepPeriod = 8;
    this.uniforms.u_levelsSweepSpeed = 1;
    this.uniforms.u_sweepActiveStart = 0;
    this.uniforms.u_sweepActiveLength = 8;
    this.uniforms.u_scanStartLuma = END_CARD_PARAMS.scanStartLuma - over;
    this.uniforms.u_scanEndLuma = END_CARD_PARAMS.scanEndLuma + over;
    this.uniforms.u_timer =
      (0.08 + 0.84 * (0.5 - 0.5 * Math.cos((Math.PI * sweepTimeSeconds) / 8))) *
      8;
    this.uniforms.u_imageWave = 0.002 * envelope;
    this.uniforms.u_waveTime = sweepTimeSeconds;
  }

  render() {
    const { gl } = this;
    if (gl.isContextLost()) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.pixelWidth, this.pixelHeight);
    gl.disable(gl.BLEND);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.drawProgram(this.mainProgram, this.uniforms);
  }

  isLost() {
    return this.gl.isContextLost();
  }

  dispose() {
    const { gl } = this;
    if (gl.isContextLost()) return;
    this.blurFboA.dispose();
    this.blurFboB.dispose();
    gl.deleteTexture(this.sourceTexture);
    gl.deleteTexture(this.blankTexture);
    gl.deleteProgram(this.blurProgram.program);
    gl.deleteProgram(this.mainProgram.program);
    gl.deleteVertexArray(this.vao);
    gl.deleteBuffer(this.posBuffer);
    gl.deleteBuffer(this.uvBuffer);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
}
