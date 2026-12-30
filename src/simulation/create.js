import { ARMADA, RAID, RELAY } from '../content/modes.js';
import { Battle } from '../battle.js';
import { Campaign } from '../campaign.js';
import { Armada } from '../armada.js';
import { Relay } from '../relay.js';
import { Raid } from '../raid.js';

// The browser, authoritative rooms and the result verifier use the same
// constructors. Supply a seed for replays, otherwise let the match choose.
export function createMatch(config, seed) {
  if (config.mission) return new Campaign(config, seed);
  switch (config.mode) {
    case ARMADA:
      return new Armada(config, seed);
    case RELAY:
      return new Relay(config, seed);
    case RAID:
      return new Raid(config, seed);
    default:
      return new Battle(config, seed);
  }
}
