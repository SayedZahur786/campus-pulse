// FROZEN CONTRACT (contracts-v1). Mode metadata only; logic lives in src/lib/engine. Source: docs/MASTER_PLAN.md §6.2
import type { Family, ModeId, PackId, Phase, PresetId, Spice } from './types';

export interface ModeDef {
  id: ModeId; family: Family; name: string; emoji: string; tagline: string;
  minPlayers: number; needsSubject: boolean; p1?: boolean;
  phases: Phase[]; timers: Partial<Record<Phase, number>>;
  maxLen?: number;
}
export const MODES: Record<ModeId, ModeDef> = {
  hot_seat:     { id:'hot_seat', family:'write_vote', name:'Hot Seat', emoji:'🔥', tagline:'One friend in the seat. Roast with love.', minPlayers:3, needsSubject:true,  phases:['intro','answer','vote','reveal'], timers:{intro:4,answer:45,vote:25,reveal:12}, maxLen:90 },
  pitch_battle: { id:'pitch_battle', family:'write_vote', name:'Pitch Battle', emoji:'🦈', tagline:'One line. One pitch. Sharks are watching.', minPlayers:3, needsSubject:false, phases:['intro','answer','vote','reveal'], timers:{intro:4,answer:60,vote:25,reveal:12}, maxLen:90 },
  herd:         { id:'herd', family:'herd', name:'Herd', emoji:'🐄', tagline:'Think like the group. Don\'t be the pink cow.', minPlayers:3, needsSubject:false, phases:['intro','answer','reveal'], timers:{intro:4,answer:25,reveal:12}, maxLen:30 },
  most_likely:  { id:'most_likely', family:'pick_player', name:'Most Likely', emoji:'👑', tagline:'Point at your friend. Everyone knows.', minPlayers:3, needsSubject:false, phases:['intro','vote','reveal'], timers:{intro:4,vote:20,reveal:12} },
  mind_reader:  { id:'mind_reader', family:'predict', name:'Mind Reader', emoji:'🔮', tagline:'Answer. Then guess how many agreed.', minPlayers:2, needsSubject:false, phases:['intro','answer','reveal'], timers:{intro:4,answer:20,reveal:12} },
  turing:       { id:'turing', family:'write_vote', name:'Turing', emoji:'🤖', tagline:'One of these answers is the AI. Find it.', minPlayers:3, needsSubject:false, p1:true, phases:['intro','answer','vote','reveal'], timers:{intro:4,answer:45,vote:25,reveal:12}, maxLen:90 },
  bluff:        { id:'bluff', family:'write_vote', name:'Bluff', emoji:'🃏', tagline:'Fake the answer. Find the truth.', minPlayers:3, needsSubject:false, p1:true, phases:['intro','answer','vote','reveal'], timers:{intro:4,answer:45,vote:25,reveal:12}, maxLen:60 },
};
export const PRESETS: Record<PresetId, { name: string; playlist: ModeId[]; pack: PackId; spice: Spice }> = {
  party_mix:    { name:'Party Mix',     playlist:['hot_seat','herd','most_likely','mind_reader','pitch_battle'], pack:'party', spice:1 },
  hacker_house: { name:'Hacker House',  playlist:['pitch_battle','hot_seat','mind_reader','most_likely','turing'], pack:'hacker_house', spice:1 },
  trip:         { name:'Trip / Resort', playlist:['hot_seat','herd','most_likely','bluff','mind_reader'], pack:'trip', spice:1 },
  campus:       { name:'Campus',        playlist:['herd','mind_reader','most_likely','hot_seat'], pack:'campus', spice:0 },
};
