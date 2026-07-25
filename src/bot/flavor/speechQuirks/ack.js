import { pickFlavor } from "../../utils/flair.js";
import { ACK_LINES } from "./generated/ack.js";

export function pickSpeechAck(extra = []) {
  const pool = extra.length ? [...ACK_LINES, ...extra] : ACK_LINES;
  return pickFlavor(pool);
}

export function buildAckReply(rules, demoText) {
  const lines = [
    "noted seriously I'll do that",
    "got it — from now on yeah",
    "ok fine you want human bot you get human bot",
    "analyzed your message. rule saved",
    "yeah I parsed that. watch",
    "seriously? alright",
    "this is my life now",
    "rule locked in",
    "copy that",
    "understood bestie",
  ];
  const ack = pickSpeechAck(lines);
  if (demoText) return `${ack}\n*demo:* ${demoText}`;
  return ack;
}
