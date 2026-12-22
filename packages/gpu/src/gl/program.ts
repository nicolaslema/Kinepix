export interface Program {
  handle: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
}

export function createProgram(
  gl: WebGL2RenderingContext,
  vertex: string,
  fragment: string,
  feedback?: string[]
): Program {
  const handle = gl.createProgram();
  if (!handle) throw new Error("WebGL2 could not create a program.");
  const shaders = [compile(gl, gl.VERTEX_SHADER, vertex), compile(gl, gl.FRAGMENT_SHADER, fragment)];
  for (const shader of shaders) gl.attachShader(handle, shader);
  if (feedback) gl.transformFeedbackVaryings(handle, feedback, gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(handle);
  for (const shader of shaders) gl.deleteShader(shader);
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
    throw new Error(`WebGL2 program failed to link: ${gl.getProgramInfoLog(handle)}`);
  }

  const uniforms: Program["uniforms"] = {};
  const total = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < total; i++) {
    const name = gl.getActiveUniform(handle, i)?.name;
    if (name) uniforms[name.replace("[0]", "")] = gl.getUniformLocation(handle, name);
  }
  return { handle, uniforms };
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("WebGL2 could not create a shader.");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`WebGL2 shader failed to compile: ${gl.getShaderInfoLog(shader)}`);
  }
  return shader;
}
