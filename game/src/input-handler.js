// Keyboard and mouse, translated into keeper intentions. The handler owns
// no game rules: it reports "walk north", "flare", "clicked this pixel",
// and main.js decides what those mean in each screen.

import { VIEW_WIDTH, VIEW_HEIGHT } from "./game-config.js";

const KEY_DIRECTIONS = {
  ArrowUp: "north",
  KeyW: "north",
  ArrowRight: "east",
  KeyD: "east",
  ArrowDown: "south",
  KeyS: "south",
  ArrowLeft: "west",
  KeyA: "west",
};

export function attachInput(canvas, game, actions) {
  const heldDirections = [];

  function currentDirection() {
    return heldDirections.length > 0 ? heldDirections[heldDirections.length - 1] : null;
  }

  window.addEventListener("keydown", (event) => {
    const direction = KEY_DIRECTIONS[event.code];
    if (direction) {
      event.preventDefault();
      if (!heldDirections.includes(direction)) heldDirections.push(direction);
      actions.walk(currentDirection());
      return;
    }
    if (event.code === "Space") {
      event.preventDefault();
      actions.flare();
    } else if (event.code === "KeyP" || event.code === "Escape") {
      actions.pauseToggle();
    } else if (event.code === "KeyR") {
      actions.restart();
    } else if (event.code === "KeyM") {
      actions.muteToggle();
    } else if (event.code === "Enter") {
      actions.confirm();
    }
  });

  window.addEventListener("keyup", (event) => {
    const direction = KEY_DIRECTIONS[event.code];
    if (!direction) return;
    const at = heldDirections.indexOf(direction);
    if (at >= 0) heldDirections.splice(at, 1);
    actions.walk(currentDirection());
  });

  function toGamePixels(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW_WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * VIEW_HEIGHT,
    };
  }

  canvas.addEventListener("mousemove", (event) => {
    const point = toGamePixels(event);
    game.mouse.x = point.x;
    game.mouse.y = point.y;
    actions.hover(point.x, point.y);
  });

  canvas.addEventListener("mousedown", (event) => {
    const point = toGamePixels(event);
    game.mouse.x = point.x;
    game.mouse.y = point.y;
    actions.click(point.x, point.y);
  });

  canvas.addEventListener("touchstart", (event) => {
    event.preventDefault();
    const touch = event.changedTouches[0];
    const point = toGamePixels(touch);
    game.mouse.x = point.x;
    game.mouse.y = point.y;
    actions.click(point.x, point.y);
  }, { passive: false });

  // The canvas fills the window while keeping its 16:9 stage.
  function fitCanvasToWindow() {
    const scale = Math.min(window.innerWidth / VIEW_WIDTH, window.innerHeight / VIEW_HEIGHT);
    canvas.style.width = Math.floor(VIEW_WIDTH * scale) + "px";
    canvas.style.height = Math.floor(VIEW_HEIGHT * scale) + "px";
  }
  window.addEventListener("resize", fitCanvasToWindow);
  fitCanvasToWindow();
}
