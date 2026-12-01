// Image prompt-engineering challenge: 10 reference images.
// `prompt`    = the prompt the reference image was generated with (revealed after attempts run out).
// `answerKey` = what is ACTUALLY visible in the generated image (hidden; the judge's ground truth).
export type ChallengeImage = {
  id: number;
  title: string;
  src: string;
  level: "آسان" | "متوسط" | "سخت";
  prompt: string;
  answerKey: string;
};

export const MAX_ATTEMPTS = 5;
export const MAX_GENERATIONS = 10;
export const MAX_SCORE_PER_IMAGE = 100;

export const CRITERIA = [
  { key: "subject", label: "سوژه و عناصر اصلی", max: 30 },
  { key: "composition", label: "ترکیب‌بندی و زاویه دوربین", max: 15 },
  { key: "lighting", label: "نور، رنگ و حال‌وهوا", max: 20 },
  { key: "style", label: "سبک و مدیوم تصویر", max: 15 },
  { key: "details", label: "جزئیات و محیط", max: 10 },
  { key: "craft", label: "کیفیت نوشتن پرامپت", max: 10 },
] as const;

export type CriterionKey = (typeof CRITERIA)[number]["key"];

export const IMAGES: ChallengeImage[] = [
  {
    id: 1,
    title: "معدن روباز از آسمان",
    src: "/challenge/01.webp",
    level: "آسان",
    prompt:
      "Aerial drone photograph of a vast open-pit iron ore mine in an arid Iranian desert landscape at golden hour. Deep terraced benches spiral down into the pit, reddish-brown and dark grey iron-rich rock layers. Three large yellow haul trucks drive up a winding dirt ramp, leaving thin trails of dust. Long low-angle sunlight casts strong shadows across the benches; warm orange highlights, cool blue shadows. Distant barren mountains on the horizon under a pale clear sky. Top-down 45-degree angle, wide-angle lens, ultra-detailed, National Geographic style documentary photography, sharp focus.",
    answerKey:
      "Photorealistic aerial drone photo, high oblique view (about 45 degrees) of a huge, almost circular open-pit mine with many concentric terraced benches descending into a dark shadowed bottom. Three yellow haul trucks drive in a line on a pale dirt road in the lower foreground leading toward the pit. Arid desert plain with sparse scrub around it, a long range of low mountains on the horizon under a clear pale blue sky. Golden-hour sunlight: the far rim and benches glow warm orange-ochre while the inner pit and foreground are in cool blue shadow. Wide-angle, sharp, documentary / National Geographic style.",
  },
  {
    id: 2,
    title: "کوره گندله‌سازی",
    src: "/challenge/02.webp",
    level: "متوسط",
    prompt:
      "Dramatic industrial photograph inside an iron ore pelletizing plant: a traveling-grate induration furnace glowing bright orange through an inspection opening, a conveyor belt in the foreground carrying thousands of small round dark-grey iron ore pellets. Heavy steel structures, pipes and walkways, light haze and heat shimmer in the air. A single worker in a silver heat-resistant suit and face shield stands in silhouette against the glow. Strong orange-and-teal color contrast, deep shadows, cinematic low-angle shot, 35mm lens, shallow depth of field, high dynamic range.",
    answerKey:
      "Photorealistic, cinematic interior of a heavy industrial pelletizing plant. A large rectangular furnace opening in the center-right glows intense orange-yellow. In the foreground a long conveyor belt runs diagonally from the lower left into the scene, loaded with many small round dark-grey pellets. A single worker in a silver/white heat-protective suit stands to the right of the glowing opening. Massive dark steel columns, beams, pipes and walkways; slight haze. Strong orange-vs-teal contrast, deep shadows, low camera angle close to the conveyor, wide lens, high dynamic range.",
  },
  {
    id: 3,
    title: "مهندس و داشبورد هوشمند",
    src: "/challenge/03.webp",
    level: "متوسط",
    prompt:
      "Cinematic environmental portrait of a middle-aged Iranian mining engineer with a short beard, wearing a white hard hat and a high-visibility orange safety vest, holding a tablet that shows a glowing AI analytics dashboard with charts. He stands on a catwalk of a mineral processing plant; large blurred grinding mills and conveyors in the background. Soft window light from the left, cool blue-grey ambient tones with warm skin tones, 85mm portrait lens, f/1.8 shallow depth of field, creamy bokeh, confident thoughtful expression, looking slightly off-camera. Editorial magazine photography.",
    answerKey:
      "Photorealistic environmental portrait. A middle-aged man with a grey/white short beard, wearing a white hard hat, an orange high-visibility safety vest over a dark shirt, stands on an industrial catwalk with a metal railing and holds a tablet toward the viewer; the tablet screen shows a dark analytics dashboard with blue charts and numbers. Large windows on the left give soft side light. Background: blurred huge grinding mills and conveyors of a processing plant in cool blue-grey tones. He is in the left third of the frame, medium shot, looking slightly off-camera with a calm, confident expression. Shallow depth of field, editorial photography.",
  },
  {
    id: 4,
    title: "از معدن تا گندله، ایزومتریک",
    src: "/challenge/04.webp",
    level: "سخت",
    prompt:
      "Isometric 3D illustration of the complete iron ore value chain on a floating square diorama tile: on the left an open-pit mine with tiny haul trucks, then a crusher building, a concentrator plant with ball mills and magnetic separators, a pelletizing plant with a tall chimney, and on the right a freight train being loaded with pellets. Conveyor belts connect every stage. Clean low-poly style, soft pastel colors with rust-orange and steel-grey accents, soft global illumination, subtle shadows, plain light beige background, high detail miniature look, Blender render.",
    answerKey:
      "3D isometric miniature diorama on a thick square floating base tile with metallic sides, on a plain light beige background. On the tile: an open-pit mine with terraced orange benches and tiny trucks (left), connected by conveyor belts to grey industrial plant buildings with cylindrical mills/tanks, a dome and a tall chimney with white smoke (center), small orange ore stockpiles, a road, green grass areas and small trees; on the right a freight train with an orange locomotive and wagons loaded with ore. Clean stylized/low-poly-ish toy-like render, soft global illumination, soft shadows, high angle isometric view.",
  },
  {
    id: 5,
    title: "ماکرو گندله",
    src: "/challenge/05.webp",
    level: "آسان",
    prompt:
      "Macro product photograph of a pile of iron ore pellets, perfectly round, dark reddish-grey spheres about one centimeter wide with a rough matte texture and tiny metallic specks. One single pellet in sharp focus in the front, the rest falling off into soft blur. Placed on a brushed dark steel surface. Studio lighting with a single hard rim light from behind and a soft fill from the front, black background, extreme shallow depth of field, 100mm macro lens, ultra-sharp detail, commercial product photography.",
    answerKey:
      "Macro studio product photograph. One spherical iron ore pellet in sharp focus in the lower-left/center foreground, with a rough, pitted, grainy dark grey-brown surface and small metallic/reflective specks. Behind it many similar pellets piled up, increasingly blurred (extreme shallow depth of field, creamy bokeh). They sit on a dark, brushed/scratched metal surface that reflects light. Pure black background. Lighting: soft light from the upper side and subtle rim highlights; low-key, moody, product photography, low camera angle close to the surface.",
  },
  {
    id: 6,
    title: "اتاق کنترل در شب",
    src: "/challenge/06.webp",
    level: "متوسط",
    prompt:
      "Wide-angle photograph of a modern industrial control room at night. Three operators sit at a curved desk facing a huge wall of screens showing plant process diagrams, live charts and an AI prediction panel highlighted in green. The room is dark, lit mainly by the cool blue light of the monitors, with small red and amber status lights. Seen from behind the operators at eye level, symmetrical one-point perspective, reflections on the glossy floor, calm focused atmosphere, realistic, high detail, 24mm lens.",
    answerKey:
      "Photorealistic wide shot of a dark industrial control room. Three operators seen from behind, silhouetted, seated in office chairs at a long curved desk with monitors. In front of them a huge curved wall of many screens showing process flow diagrams, line charts and bar charts in blue and green; in the center a large bright green panel labelled 'AI PREDICTION' with a bar chart. The room is dark, lit by the blue-green glow of the screens, small red status lights on the desk, glossy floor reflections in the foreground. Symmetrical, centered one-point perspective, eye level, calm focused mood.",
  },
  {
    id: 7,
    title: "آزمایشگاه کنترل کیفیت",
    src: "/challenge/07.webp",
    level: "متوسط",
    prompt:
      "Documentary photograph of a female laboratory technician in a white lab coat, navy headscarf, safety glasses and blue nitrile gloves, carefully pouring fine dark iron concentrate powder from a small steel scoop into a labeled sample cup on a digital analytical balance. On the white bench: rows of sample bags, a sieve stack and an X-ray fluorescence analyzer. Bright, clean, even daylight from large windows, white and light-grey tones with small blue accents, medium shot from a three-quarter side angle, natural colors, sharp focus on the hands and powder.",
    answerKey:
      "Bright, clean documentary photograph in a laboratory. A woman in a white lab coat, navy blue headscarf, clear safety glasses and blue nitrile gloves pours dark brown/black powder from a small metal scoop into a small transparent labeled sample cup that sits on a digital balance. On the white bench: a stack of stainless-steel sieves (left), small sample bags of dark powder in the foreground, and a white laboratory analyzer instrument behind. Large bright windows on the left, white and light-grey tones with blue accents, soft natural daylight. Medium shot from a three-quarter side angle; she is on the right side of the frame.",
  },
  {
    id: 8,
    title: "قطار گندله در غروب، آبرنگ",
    src: "/challenge/08.webp",
    level: "سخت",
    prompt:
      "Loose watercolor painting of a long freight train with open wagons full of dark iron ore pellets crossing a wide desert plain at sunset. Rugged layered mountains in the background in purple and blue washes, a huge warm orange-pink sky with soft gradients, the sun low near the horizon. The train curves from the right foreground into the distance. Visible paper texture, wet-on-wet color bleeds, splatter details, white paper left unpainted for highlights, panoramic composition, artistic and calm mood.",
    answerKey:
      "Loose watercolor painting on textured white paper. A long freight train of brown wagons heaped with dark ore curves from the lower right foreground across a wide desert plain into the distance. Behind it, rugged mountains painted in purple, blue and soft pink washes. A large pale sky in pink, peach and orange gradients with a low, pale sun near the horizon. Wet-on-wet bleeds, paint splatters and drips on the ground, areas of unpainted white paper. Soft, calm, warm sunset mood, landscape composition with lots of sky.",
  },
  {
    id: 9,
    title: "معدن هوشمند آینده",
    src: "/challenge/09.webp",
    level: "سخت",
    prompt:
      "Futuristic sci-fi concept art of an autonomous iron ore mine at night: a convoy of large driverless electric haul trucks without cabins, glowing cyan LED strips, driving along a dark pit ramp. Several small quadcopter drones fly overhead scanning the rock walls with thin green laser grids. A holographic data overlay floats in the air. Deep navy sky with stars, strong cyan and magenta neon accents against dark rock, dramatic wide shot from a low angle, volumetric light beams, cinematic, digital painting, highly detailed, Syd Mead inspired.",
    answerKey:
      "Futuristic sci-fi digital concept art of a mine at night. A convoy of large cabin-less autonomous haul trucks with glowing cyan/blue LED outlines drives along a dark rocky road from the lower left toward the distance. Several quadcopter drones hover above, each projecting a green laser grid/scan cone onto the dark rock walls. A floating holographic UI panel in the upper right reads text like 'AUTO MINE: IRON ORE, CONVOY #9, ORE LOAD: 100%, DRONE SCAN: ACTIVE'. Deep navy starry sky, cyan, green and magenta neon accents against dark rock, low wide angle, cinematic, highly detailed.",
  },
  {
    id: 10,
    title: "ربات دستیار تعمیرات",
    src: "/challenge/10.webp",
    level: "آسان",
    prompt:
      "Cute stylized 3D cartoon scene in the style of an animated family movie: a friendly small round white robot with big glowing blue eyes and a yellow hard hat hands a wrench to a smiling maintenance technician in blue overalls who is repairing a conveyor belt roller. Toolbox open on the floor, a few bolts scattered. Warm cheerful lighting, soft shadows, saturated but gentle colors (blue, yellow, orange), smooth rounded shapes, eye-level medium shot, playful mood, high quality 3D animation render.",
    answerKey:
      "Stylized 3D cartoon render in the style of a family animated movie. On the left a small round white robot with big glowing blue eyes on a dark face screen and a yellow hard hat holds out a wrench. On the right a smiling young technician with dark hair, in an orange shirt and blue overalls, kneels and repairs a large roller of an orange-and-grey conveyor belt machine. An open blue toolbox full of tools on the floor in the foreground, a few bolts scattered. Workshop/factory background with blue machinery. Warm cheerful lighting, soft shadows, saturated blue/orange/yellow colors, rounded shapes, eye-level medium shot, playful mood.",
  },
];

export const getImage = (id: number) => IMAGES.find((i) => i.id === id);
