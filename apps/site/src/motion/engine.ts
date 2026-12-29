import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

// Loaded with ScrollTrigger after the first interaction.
gsap.registerPlugin(ScrollTrigger);
gsap.config({ force3D: true });
gsap.defaults({ overwrite: "auto" });
gsap.ticker.lagSmoothing(500, 33);

export { gsap, ScrollTrigger };
