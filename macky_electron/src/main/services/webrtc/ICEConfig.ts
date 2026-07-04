import { STUN_SERVERS } from '../../../shared/constants';
import type { TURNServerConfig } from '../../../shared/types';

export interface RTCConfiguration {
  iceServers: RTCIceServer[];
}

export function getICEConfig(turn: TURNServerConfig | null): RTCConfiguration {
  const iceServers: RTCIceServer[] = STUN_SERVERS.map((url) => ({ urls: url }));
  if (turn?.url) {
    iceServers.push({
      urls: turn.url,
      username: turn.username || undefined,
      credential: turn.credential || undefined,
    });
  }
  return { iceServers };
}
