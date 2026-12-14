import { FRAGMENT_SHADER_SRC, VERTEX_SHADER_SRC } from "./shaders";
import type { WebGLRendererHandle } from "./types";

export function createWebGLRenderer(
  canvas: HTMLCanvasElement,
): WebGLRendererHandle | null {
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "low-power",
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;

  const compile = (type: number, source: string): WebGLShader | null => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  };

  const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
  const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }

  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  const buffer = gl.createBuffer();
  if (!buffer) {
    gl.deleteProgram(program);
    return null;
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );

  const posLoc = gl.getAttribLocation(program, "a_pos");
  const uRes = gl.getUniformLocation(program, "u_res");
  const uTime = gl.getUniformLocation(program, "u_time");
  const uIsDark = gl.getUniformLocation(program, "u_isDark");
  const uReveal = gl.getUniformLocation(program, "u_reveal");
  const uBase = gl.getUniformLocation(program, "u_base");
  const uC0 = gl.getUniformLocation(program, "u_c0");
  const uC1 = gl.getUniformLocation(program, "u_c1");
  const uC2 = gl.getUniformLocation(program, "u_c2");
  const uC3 = gl.getUniformLocation(program, "u_c3");

  return {
    render(pixelWidth, pixelHeight, timeSec, palette, revealAmount) {
      if (gl.isContextLost()) return;
      gl.viewport(0, 0, pixelWidth, pixelHeight);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      gl.uniform2f(uRes, pixelWidth, pixelHeight);
      gl.uniform1f(uTime, timeSec);
      gl.uniform1f(uIsDark, palette.isDark ? 1 : 0);
      gl.uniform1f(uReveal, revealAmount);
      gl.uniform3fv(uBase, palette.baseRgb);
      gl.uniform3fv(uC0, palette.cloudsRgb[0]);
      gl.uniform3fv(uC1, palette.cloudsRgb[1]);
      gl.uniform3fv(uC2, palette.cloudsRgb[2]);
      gl.uniform3fv(uC3, palette.cloudsRgb[3]);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
