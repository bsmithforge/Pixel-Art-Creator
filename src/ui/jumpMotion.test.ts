import { expect, it } from "vitest";
import { jumpHeight } from "./jumpMotion";

it("joins takeoff, apex and descent continuously, landing exactly on the ground", () => {
  expect(jumpHeight("rise", 0)).toBe(0);
  expect(jumpHeight("rise", 1)).toBe(jumpHeight("apex", 0));
  expect(jumpHeight("apex", 1)).toBe(jumpHeight("fall", 0));
  expect(jumpHeight("apex", 0.5)).toBeGreaterThan(jumpHeight("rise", 1));
  expect(jumpHeight("fall", 1)).toBe(0);
  for (const key of ["crouch", "land", "recover"]) for (const t of [0, 0.5, 1]) expect(jumpHeight(key, t)).toBe(0);
});
