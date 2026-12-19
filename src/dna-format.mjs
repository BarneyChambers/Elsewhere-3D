// Standalone so the unbundled WebSocket lobby can reject invalid profiles.
export const validDNA=code=>typeof code==='string'&&(
  code.length===53&&/^A[0-9a-f]{8}[\w-]{44}$/.test(code)||
  code.length===55&&/^B[0-9a-f]{8}[\w-]{45}[01]$/.test(code))
