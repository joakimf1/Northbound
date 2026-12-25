import type { Mesh } from 'three'

/**
 * Whether any of a mesh shows past what stands before it. The graphics card
 * counts while it draws, so the answer is a picture or two old. Until there is
 * one, and if it never comes, the mesh is taken to show.
 */
export function sighted(mesh: Mesh) {
  let gl: WebGL2RenderingContext | undefined,
    query: WebGLQuery | null = null
  let counting = false,
    asked = 0,
    shows = true
  mesh.onBeforeRender = (renderer) => {
    if (asked) return
    gl = renderer.getContext() as WebGL2RenderingContext
    query ??= gl.createQuery()
    if (!query) return
    gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, query)
    counting = true
  }
  mesh.onAfterRender = () => {
    if (!counting) return
    gl!.endQuery(gl!.ANY_SAMPLES_PASSED_CONSERVATIVE)
    counting = false
    asked = 1
  }
  /** Ask once for each picture. */
  return () => {
    if (!asked) return shows
    if (gl!.getQueryParameter(query!, gl!.QUERY_RESULT_AVAILABLE)) {
      shows = !!gl!.getQueryParameter(query!, gl!.QUERY_RESULT)
      asked = 0
    } else if (++asked > 60) {
      // Lost with its context.
      query = null
      asked = 0
      shows = true
    }
    return shows
  }
}
