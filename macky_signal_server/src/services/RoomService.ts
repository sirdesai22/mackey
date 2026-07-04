export function generateRoomId(hostCode: string, mobileSessionId: string): string {
  return `${hostCode}:${mobileSessionId}`;
}
