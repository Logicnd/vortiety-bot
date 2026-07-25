import config from "../config.js";

export function isOwner(userId) {
  return config.ownerIds.includes(userId);
}

export function isAdmin(userId) {
  return config.adminIds.includes(userId);
}

export function canUseModeration(userId) {
  return isAdmin(userId) || isOwner(userId);
}

export function canUseOwner(userId) {
  return isOwner(userId);
}
