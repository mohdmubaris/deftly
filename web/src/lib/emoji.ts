/**
 * 3D emoji artwork: Microsoft Fluent Emoji (MIT licence), served from jsDelivr.
 * The apps bundle the same PNGs (see docs/DESIGN.md).
 */
const BASE = "https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets";

const PATHS = {
  page: "Page facing up/3D/page_facing_up_3d.png",
  phone: "Mobile phone/3D/mobile_phone_3d.png",
  scissors: "Scissors/3D/scissors_3d.png",
  clamp: "Clamp/3D/clamp_3d.png",
  mic: "Studio microphone/3D/studio_microphone_3d.png",
  camera: "Camera with flash/3D/camera_with_flash_3d.png",
  sparkles: "Sparkles/3D/sparkles_3d.png",
  wave: "Waving hand/Default/3D/waving_hand_3d_default.png",
  party: "Party popper/3D/party_popper_3d.png",
  lock: "Locked/3D/locked_3d.png",
  gem: "Gem stone/3D/gem_stone_3d.png",
  rocket: "Rocket/3D/rocket_3d.png",
  robot: "Robot/3D/robot_3d.png",
  cool: "Smiling face with sunglasses/3D/smiling_face_with_sunglasses_3d.png",
  starstruck: "Star-struck/3D/star-struck_3d.png",
  shield: "Shield/3D/shield_3d.png",
  laptop: "Laptop/3D/laptop_3d.png",
  sweat: "Grinning face with sweat/3D/grinning_face_with_sweat_3d.png",
  crown: "Crown/3D/crown_3d.png",
  memo: "Memo/3D/memo_3d.png",
  notepad: "Spiral notepad/3D/spiral_notepad_3d.png",
  alarm: "Alarm clock/3D/alarm_clock_3d.png",
} as const;

export type EmojiName = keyof typeof PATHS;
export const EMOJI_NAMES = Object.keys(PATHS) as EmojiName[];
export const emojiUrl = (name: EmojiName) => `${BASE}/${encodeURI(PATHS[name])}`;
