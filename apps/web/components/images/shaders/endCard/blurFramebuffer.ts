export class BlurFramebuffer {
  readonly width = 512;
  readonly height = 512;
  readonly texture: WebGLTexture;
  readonly framebuffer: WebGLFramebuffer;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    preferHalfFloat: boolean,
  ) {
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) {
      if (tex) gl.deleteTexture(tex);
      if (fbo) gl.deleteFramebuffer(fbo);
      throw new Error("Failed to allocate blur FBO");
    }
    this.texture = tex;
    this.framebuffer = fbo;

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.allocate(preferHalfFloat);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      tex,
      0,
    );
    if (
      preferHalfFloat &&
      gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE
    ) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      this.allocate(false);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  private allocate(halfFloat: boolean) {
    const { gl } = this;
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      halfFloat ? gl.RGBA16F : gl.RGBA8,
      this.width,
      this.height,
      0,
      gl.RGBA,
      halfFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
      null,
    );
  }

  dispose() {
    if (!this.gl.isContextLost()) {
      this.gl.deleteFramebuffer(this.framebuffer);
      this.gl.deleteTexture(this.texture);
    }
  }
}
