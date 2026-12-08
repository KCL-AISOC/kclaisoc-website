# Phase 9: Committee photos with a lion background

**Deferred on 8 December 2026.** Resume when the Committee has better photos.

The Committee page currently uses a text only roster and profiles. The setup and photo count in the original brief below predate the photo removal in commit `8f7ab82`. Check the current roster against the new photos when resuming.

Livingbridge reference: livingbridge.com/people, "Our Team". Every photo is black and white, cut out, the same crop and scale, with the name underneath on a thin rule.

Ours on committee.html. Current setup: 11 cards (.committee-card > .committee-photo > img, then .committee-name and .committee-role), photos in assets/committee/*.jpg shown at about 291×320 with object-fit cover. Sizes vary from 768×1024 to 1929×1612. chloe.jpg is full body, muntasir.jpg is a mirror selfie. Soraya has no photo and shows an "S" placeholder. Cards are focusable and open a profile view.

1. Cut out each person with a local background removal tool installed as a dev tool only (for example rembg). Leave the original JPGs untouched. Save transparent WebP cut outs in assets/committee/cutouts/ at 400px and 800px wide.
2. Frame everyone head and shoulders at 4:5 with the same head size and eye line, shoulders running off the bottom. Make a contact sheet of all 11 in design-src/ so I can compare.
3. List every photo that is too low resolution or awkward (phone in hand, other people, cropped head) so I can ask those members for new photos.
4. Reuse assets/images/lion-mini.svg from Phase 0 (create it if missing), and make a repeating tile of many small lions (assets/images/lion-pattern.svg): staggered grid, alternate rows offset, a few slightly rotated, gold at about 15 percent opacity. Use it as the background of a navy photo box, with a different background-position per card.
5. The cut out sits at the bottom of the box in black and white (CSS grayscale filter). Hover and keyboard focus: colour fades back in over 0.5s, the lions brighten to about 30 percent and drift up a few pixels, and a thin gold line under the photo grows from left to right. Reduced motion: colour change only.
6. Thin rule, then the existing name and role. Keep the profile view and keyboard behaviour. If the profile view shows a photo, use the cut out on the same background.
7. Soraya: same navy lion box with a large gold "S" in Fraunces until she has a photo.
8. Lazy load, set width and height, serve 400 or 800 with srcset, keep all committee images under about 1.5MB together.
