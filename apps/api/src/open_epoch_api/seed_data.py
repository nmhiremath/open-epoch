"""Curated catalog from 13.8 billion years before 2000 CE to the present.

The walking-skeleton anchors stay in this module, with the same bounds as the
fixtures in ``packages/spec/fixtures``. ``seed_balanced`` adds the regional
and deep-time rows that bring the catalog to about 140 items, plus the
geological, ancient-civilization, and modern presets and two further
comparisons.

Every row is canonical. A later ingestion path must set ``status`` to staged
itself; this catalog refuses to.
"""

from __future__ import annotations

from dataclasses import dataclass, field


def src(
    title: str,
    citation: str,
    url: str | None = None,
    perspective: str | None = None,
) -> dict[str, str]:
    row = {"title": title, "citation": citation}
    if url:
        row["url"] = url
    if perspective:
        row["perspective"] = perspective
    return row


ICS = "https://stratigraphy.org/chart/"
PLANCK = "https://arxiv.org/abs/1807.06209"


@dataclass(frozen=True)
class PeriodSeed:
    id: str
    title: str
    summary: str
    system: str
    spatial_scope: str
    start_bp: float
    end_bp: float
    precision: str
    uncertainty_years: float
    scale_level: int
    significance_tier: int
    track_id: str
    pack_ids: tuple[str, ...]
    sources: tuple[dict[str, str], ...]
    parent_id: str | None = None
    perspective_notes: str | None = None
    aliases: tuple[str, ...] = ()
    tags: tuple[str, ...] = ()
    min_span_bp: float | None = None
    max_span_bp: float | None = None
    status: str = "canonical"


@dataclass(frozen=True)
class EventSeed:
    id: str
    title: str
    summary: str
    domain: str
    region: str
    start_bp: float
    end_bp: float
    precision: str
    uncertainty_years: float
    scale_level: int
    significance_tier: int
    track_id: str
    pack_ids: tuple[str, ...]
    sources: tuple[dict[str, str], ...]
    parent_id: str | None = None
    perspective_notes: str | None = None
    aliases: tuple[str, ...] = ()
    tags: tuple[str, ...] = ()
    min_span_bp: float | None = None
    max_span_bp: float | None = None
    status: str = "canonical"


@dataclass(frozen=True)
class PresetSeed:
    id: str
    title: str
    summary: str
    start_bp: float
    end_bp: float
    scale_mode: str
    focus_bp: float | None
    pack_ids: tuple[str, ...] = ()


@dataclass(frozen=True)
class ComparisonSeed:
    id: str
    label: str
    note: str
    spans: tuple[dict[str, object], ...] = field(default_factory=tuple)


@dataclass(frozen=True)
class Catalog:
    periods: tuple[PeriodSeed, ...]
    events: tuple[EventSeed, ...]
    presets: tuple[PresetSeed, ...]
    comparisons: tuple[ComparisonSeed, ...]

    @property
    def anchor_count(self) -> int:
        return len(self.periods) + len(self.events)


def build_catalog() -> Catalog:
    periods = (
        PeriodSeed(
            id="hadean",
            title="Hadean",
            summary="Teaching interval from the formation of Earth to the base of the Archean used on the ICS chart, 4031 Ma. The Hadean is not a ratified GSSP. It names the time before the oldest widely accepted terrestrial rock record.",
            system="geologic",
            spatial_scope="Earth",
            start_bp=4_540_000_000,
            end_bp=4_031_000_000,
            precision="ga",
            uncertainty_years=5_000_000,
            scale_level=2,
            significance_tier=2,
            track_id="earth",
            pack_ids=("earth-system",),
            sources=(
                src(
                    "International Chronostratigraphic Chart",
                    "The ICS chart places the base of the Archean at 4031 Ma. The older edge here is the conventional 4.54 Ga age of Earth, not a golden spike.",
                    ICS,
                ),
            ),
            perspective_notes="An envelope for a violent early Earth, not a single environment that lasted everywhere at once.",
            tags=("geologic-time",),
        ),
        PeriodSeed(
            id="archean",
            title="Archean Eon",
            summary="From the ICS base of the Archean at 4031 Ma to the base of the Proterozoic at 2500 Ma. The oldest widely accepted signs of life fall in this eon. The bounds are chart ages, not days.",
            system="geologic",
            spatial_scope="Earth",
            start_bp=4_031_000_000,
            end_bp=2_500_000_000,
            precision="ga",
            uncertainty_years=1_000_000,
            scale_level=2,
            significance_tier=2,
            track_id="earth",
            pack_ids=("earth-system",),
            sources=(
                src(
                    "International Chronostratigraphic Chart",
                    "ICS chart: base of the Archean 4031 Ma, base of the Proterozoic 2500 Ma.",
                    ICS,
                ),
            ),
            tags=("geologic-time",),
        ),
        PeriodSeed(
            id="proterozoic",
            title="Proterozoic Eon",
            summary="From 2500 Ma to the base of the Cambrian at 538.8 Ma. Oxygen, complex cells, and the first animals with a fossil record accumulate across this eon. It is most of Earth's history after the Archean.",
            system="geologic",
            spatial_scope="Earth",
            start_bp=2_500_000_000,
            end_bp=538_800_000,
            precision="ga",
            uncertainty_years=600_000,
            scale_level=2,
            significance_tier=2,
            track_id="earth",
            pack_ids=("earth-system",),
            sources=(
                src(
                    "International Chronostratigraphic Chart",
                    "Base of the Proterozoic 2500 Ma. Base of the Cambrian and Phanerozoic 538.8 ± 0.6 Ma, matching the cosmic fixture.",
                    ICS,
                ),
            ),
            tags=("geologic-time",),
        ),
        PeriodSeed(
            id="great-oxidation",
            title="Great Oxidation",
            summary="Teaching envelope for the Great Oxidation Event, when oxygen became a lasting part of the atmosphere. The shift took hundreds of millions of years and did not happen everywhere at once.",
            system="geologic",
            spatial_scope="Earth",
            start_bp=2_450_000_000,
            end_bp=2_050_000_000,
            precision="ga",
            uncertainty_years=100_000_000,
            scale_level=3,
            significance_tier=2,
            track_id="earth",
            pack_ids=("earth-system",),
            parent_id="proterozoic",
            sources=(
                src(
                    "Great Oxidation Event (teaching envelope)",
                    "A multi-step rise in atmospheric oxygen centered roughly 2.4–2.1 Ga. The bounds are an envelope, not a ratified GSSP pair.",
                    "https://www.nature.com/articles/nature13068",
                ),
            ),
            perspective_notes="Proxy records disagree on the steps. Narrate a long change, not a switch thrown in a single year.",
            tags=("earth-system",),
        ),
        PeriodSeed(
            id="phanerozoic",
            title="Phanerozoic Eon",
            summary="From the base of the Cambrian on the ICS chart (538.8 ± 0.6 Ma) to the model present. Hard-shelled animal fossils are common in this eon. It is not the beginning of life.",
            system="geologic",
            spatial_scope="Earth",
            start_bp=538_800_000,
            end_bp=0,
            precision="ma",
            uncertainty_years=600_000,
            scale_level=2,
            significance_tier=2,
            track_id="life",
            pack_ids=("life",),
            sources=(
                src(
                    "International Chronostratigraphic Chart",
                    "ICS chart. Base of the Cambrian and of the Phanerozoic: 538.8 ± 0.6 Ma. The end is the present.",
                    ICS,
                ),
            ),
            perspective_notes="end_bp 0 means the eon is still open at 2000 CE. The uncertainty belongs to the Cambrian base, not to the present.",
            tags=("geologic-time",),
        ),
        PeriodSeed(
            id="cambrian-radiation",
            title="Cambrian radiation",
            summary="The early Cambrian interval in which animal body plans diversify in the fossil record. The close of this item, near 520 Ma, is a round teaching bound, not an ICS boundary.",
            system="biological",
            spatial_scope="Earth",
            start_bp=538_800_000,
            end_bp=520_000_000,
            precision="ma",
            uncertainty_years=1_000_000,
            scale_level=3,
            significance_tier=2,
            track_id="life",
            pack_ids=("life",),
            parent_id="phanerozoic",
            sources=(
                src(
                    "International Chronostratigraphic Chart",
                    "Base of the Cambrian 538.8 ± 0.6 Ma. The 520 Ma end is a teaching round number for the early radiation.",
                    ICS,
                ),
            ),
            perspective_notes="Cambrian explosion is a metaphor. Several animal lineages have earlier traces. Do not narrate this as the beginning of life.",
            aliases=("Cambrian explosion",),
            tags=("evolution",),
        ),
        PeriodSeed(
            id="mesozoic",
            title="Mesozoic Era",
            summary="From the Permian–Triassic boundary at 251.902 Ma to the K–Pg boundary at 66.00 Ma. Triassic, Jurassic, and Cretaceous. Non-avian dinosaurs are a biological story inside this geologic era, not the era itself.",
            system="geologic",
            spatial_scope="Earth",
            start_bp=251_902_000,
            end_bp=66_000_000,
            precision="ma",
            uncertainty_years=100_000,
            scale_level=3,
            significance_tier=2,
            track_id="earth",
            pack_ids=("earth-system", "life"),
            parent_id="phanerozoic",
            sources=(
                src(
                    "International Chronostratigraphic Chart",
                    "ICS chart: Permian–Triassic boundary 251.902 ± 0.024 Ma, base of the Paleogene 66.00 Ma.",
                    ICS,
                ),
            ),
            tags=("geologic-time",),
        ),
        PeriodSeed(
            id="non-avian-dinosaurs",
            title="Non-avian dinosaurs",
            summary="From early unambiguous dinosaur skeletons in the Carnian, about 233.23 Ma in southern Brazil, to the K–Pg boundary at 66.00 Ma. Possible Middle Triassic precursors are disputed and are not included.",
            system="biological",
            spatial_scope="Earth",
            start_bp=233_230_000,
            end_bp=66_000_000,
            precision="ma",
            uncertainty_years=1_000_000,
            scale_level=3,
            significance_tier=1,
            track_id="life",
            pack_ids=("dinosaurs", "life"),
            parent_id="mesozoic",
            sources=(
                src(
                    "Dinosaur diversification linked with the Carnian Pluvial Episode",
                    "Benton, Bernardi, and Kinsella 2018, Nature Communications. Cites the Santa Maria Formation dinosaurs at 233.23 ± 0.73 Ma as part of the early skeletal record.",
                    "https://www.nature.com/articles/s41467-018-03996-1",
                ),
                src(
                    "International Chronostratigraphic Chart",
                    "ICS chart prints the K–Pg boundary at 66.00 Ma, used here as the end of the non-avian dinosaurs.",
                    ICS,
                ),
            ),
            perspective_notes="The start is the early skeletal record, not a proof that nothing dinosaurian is older. The ±1 million years covers that caution; the K–Pg end is much tighter.",
            aliases=("Age of Dinosaurs",),
            tags=("dinosaurs", "anchor"),
        ),
        PeriodSeed(
            id="stegosaurus",
            title="Stegosaurus",
            summary="Late Jurassic plated dinosaur. Museum ranges used here place the genus from 157 to 148 million years ago, in western North America.",
            system="biological",
            spatial_scope="western North America",
            start_bp=157_000_000,
            end_bp=148_000_000,
            precision="ma",
            uncertainty_years=1_000_000,
            scale_level=5,
            significance_tier=2,
            track_id="life",
            pack_ids=("dinosaurs", "life"),
            parent_id="non-avian-dinosaurs",
            sources=(
                src(
                    "Meet the Dinos of Deep Time",
                    "Smithsonian magazine, 2019, on the National Museum of Natural History Deep Time hall: Stegosaurus lived 157 to 148 million years ago.",
                    "https://www.smithsonianmag.com/smithsonian-institution/meet-toothy-spiky-scaly-stars-deep-time-180972271/",
                    "A museum teaching range, not a radiometric date on one skeleton.",
                ),
            ),
            perspective_notes="Other catalogues use 155–145 Ma. The comparison still holds on that range. Fossils are also reported from Portugal; this item keeps the western North American teaching range.",
            aliases=("Stegosaurus stenops",),
            tags=("dinosaurs", "jurassic"),
        ),
        PeriodSeed(
            id="tyrannosaurus-rex",
            title="Tyrannosaurus rex",
            summary="Late Cretaceous predator of western North America, 68 to 66 million years ago, ending at the K–Pg boundary.",
            system="biological",
            spatial_scope="western North America",
            start_bp=68_000_000,
            end_bp=66_000_000,
            precision="ma",
            uncertainty_years=500_000,
            scale_level=5,
            significance_tier=2,
            track_id="life",
            pack_ids=("dinosaurs", "life"),
            parent_id="non-avian-dinosaurs",
            sources=(
                src(
                    "Meet the Dinos of Deep Time",
                    "Smithsonian magazine, 2019: Tyrannosaurus rex lived 68 to 66 million years ago.",
                    "https://www.smithsonianmag.com/smithsonian-institution/meet-toothy-spiky-scaly-stars-deep-time-180972271/",
                    "A museum teaching range.",
                ),
            ),
            aliases=("T. rex",),
            tags=("dinosaurs", "cretaceous"),
        ),
        PeriodSeed(
            id="pleistocene",
            title="Pleistocene Epoch",
            summary="From the base of the Quaternary on the ICS chart, 2.58 Ma, to the base of the Holocene at 11,700 years before 2000 CE. Glacial and interglacial cycles, and the genus Homo, sit in this epoch.",
            system="geologic",
            spatial_scope="Earth",
            start_bp=2_580_000,
            end_bp=11_700,
            precision="ka",
            uncertainty_years=10_000,
            scale_level=3,
            significance_tier=2,
            track_id="earth",
            pack_ids=("earth-system",),
            parent_id="phanerozoic",
            sources=(
                src(
                    "International Chronostratigraphic Chart",
                    "ICS chart: base of the Pleistocene / Quaternary 2.58 Ma. The top is the Holocene base at 0.0117 Ma.",
                    ICS,
                ),
            ),
            perspective_notes="The ±10,000 years is a round half-width on the base. Do not narrate an ice age as one continuous winter.",
            tags=("geologic-time",),
        ),
        PeriodSeed(
            id="holocene",
            title="Holocene Epoch",
            summary="The current geologic epoch. The ICS chart places its base at 0.0117 Ma, which is 11,700 years before 2000 CE — the same zero this spec uses.",
            system="geologic",
            spatial_scope="Earth",
            start_bp=11_700,
            end_bp=0,
            precision="ka",
            uncertainty_years=100,
            scale_level=4,
            significance_tier=2,
            track_id="earth",
            pack_ids=("earth-system",),
            parent_id="phanerozoic",
            sources=(
                src(
                    "International Chronostratigraphic Chart",
                    "ICS chart. Base of the Holocene: 0.0117 Ma (11,700 years before 2000 CE).",
                    ICS,
                ),
            ),
            perspective_notes="end_bp 0 is the open top of the epoch. The ±100 years sits on the base.",
            max_span_bp=2_000_000,
            tags=("geologic-time",),
        ),
        PeriodSeed(
            id="homo-sapiens",
            title="Homo sapiens",
            summary="Our species. The Jebel Irhoud fossils are dated to 315 ± 34 thousand years and read as early members of the H. sapiens clade, with the origin spread across Africa rather than pinned to one valley. The species is extant, so the later bound is the model present.",
            system="biological",
            spatial_scope="Africa",
            start_bp=315_000,
            end_bp=0,
            precision="ka",
            uncertainty_years=34_000,
            scale_level=4,
            significance_tier=1,
            track_id="humanity",
            pack_ids=("human-history", "life"),
            sources=(
                src(
                    "New fossils from Jebel Irhoud, Morocco and the pan-African origin of Homo sapiens",
                    "Hublin et al. 2017, Nature 546, 289–292. Thermoluminescence age 315 ± 34 ka.",
                    "https://www.nature.com/articles/nature22336",
                    "One site in a pan-African argument, not a single birthplace.",
                ),
            ),
            perspective_notes="The ±34,000 years is the origin date, not uncertainty about the year 2000. Do not narrate a first human outside Africa.",
            aliases=("modern humans",),
            max_span_bp=5_000_000,
            tags=("human-origins", "anchor"),
        ),
        PeriodSeed(
            id="cultivation-origins",
            title="Origins of cultivation",
            summary="An envelope for independent origins of cultivation, including Southwest Asia, the Yangtze and Yellow basins, Mesoamerica, the Andes, New Guinea, and the African Sahel. Not one invention and not one region.",
            system="historical",
            spatial_scope="multiple regions",
            start_bp=12_000,
            end_bp=4_000,
            precision="ka",
            uncertainty_years=500,
            scale_level=5,
            significance_tier=2,
            track_id="humanity",
            pack_ids=("human-history",),
            parent_id="holocene",
            sources=(
                src(
                    "Multi-regional early cultivation",
                    "Comparative archaeological syntheses place independent cultivation in several regions across the early and middle Holocene. This item is that envelope, not a single site date.",
                    "https://www.britannica.com/topic/agriculture",
                ),
            ),
            perspective_notes="Collapsing this into the Neolithic in the Fertile Crescent erases parallel histories.",
            aliases=("origins of agriculture",),
            min_span_bp=500,
            max_span_bp=100_000,
            tags=("agriculture",),
        ),
        PeriodSeed(
            id="early-scripts",
            title="Early writing systems",
            summary="An envelope for writing systems arising in more than one place, from Mesopotamian and Egyptian scripts in the late fourth millennium BCE through early Chinese and Mesoamerican scripts. The span is the window in which those traditions appear, not the life of one script.",
            system="historical",
            spatial_scope="multiple regions",
            start_bp=5_399,
            end_bp=1_700,
            precision="century",
            uncertainty_years=200,
            scale_level=5,
            significance_tier=3,
            track_id="humanity",
            pack_ids=("human-history",),
            parent_id="holocene",
            sources=(
                src(
                    "Independent early scripts",
                    "Conventional appearances: Mesopotamian proto-cuneiform near 3400 BCE (5,399 years before 2000 CE), with Egyptian, Chinese, and Mesoamerican traditions later and not derived from one another in a single line. The later bound, near 300 CE, closes the envelope rather than dating one inscription.",
                    "https://www.britannica.com/topic/writing",
                ),
            ),
            perspective_notes="Do not narrate writing as a single invention that diffused from one cradle to everyone else.",
            aliases=("invention of writing",),
            min_span_bp=200,
            max_span_bp=20_000,
            tags=("writing",),
        ),
        PeriodSeed(
            id="old-kingdom-egypt",
            title="Old Kingdom Egypt",
            summary="Conventional span of the Egyptian Old Kingdom, about 2686–2181 BCE (4,685 to 4,180 years before 2000 CE). A cluster of dynasties in the Nile valley, not a synonym for ancient Africa.",
            system="historical",
            spatial_scope="Northeast Africa",
            start_bp=4_685,
            end_bp=4_180,
            precision="century",
            uncertainty_years=50,
            scale_level=5,
            significance_tier=3,
            track_id="humanity",
            pack_ids=("human-history", "classical-states"),
            sources=(
                src(
                    "Conventional dynastic chronology",
                    "The 2686–2181 BCE window is the classroom chronology derived from Manetho and king lists. Absolute years move by decades depending on the reconstruction. 2686 BCE is 4,685 years before 2000 CE.",
                    "https://www.britannica.com/place/ancient-Egypt/The-Old-Kingdom",
                    "One Nile-valley polity. It does not stand in for Egypt before or after these dynasties, or for the rest of Africa.",
                ),
            ),
            perspective_notes="Pair this with Aksum, Mali, and the cultivation envelope before narrating Africa as a single ancient kingdom.",
            aliases=("Egyptian Old Kingdom",),
            tags=("egypt", "classical"),
        ),
        PeriodSeed(
            id="indus-tradition",
            title="Indus tradition",
            summary="Mature Harappan cities, about 2600–1900 BCE (4,599 to 3,899 years before 2000 CE), across the Indus basin and adjacent regions. A urban tradition with its own script, not a province of Mesopotamia.",
            system="historical",
            spatial_scope="South Asia",
            start_bp=4_599,
            end_bp=3_899,
            precision="century",
            uncertainty_years=100,
            scale_level=5,
            significance_tier=3,
            track_id="humanity",
            pack_ids=("human-history", "classical-states"),
            sources=(
                src(
                    "Conventional archaeological chronology",
                    "The Mature Harappan phase is commonly placed around 2600–1900 BCE. Site chronologies differ. This is that teaching envelope.",
                    "https://www.britannica.com/topic/Indus-civilization",
                    "A South Asian urban tradition. The undeciphered script is not treated here as a derivative of cuneiform.",
                ),
            ),
            aliases=("Harappan", "Indus Valley Civilization"),
            tags=("indus", "classical"),
        ),
        PeriodSeed(
            id="olmec-horizon",
            title="Olmec horizon",
            summary="Gulf Coast Mesoamerican horizon, about 1200–400 BCE (3,199 to 2,399 years before 2000 CE). Monumental centers such as San Lorenzo and La Venta. Not an empire with a single capital, and not the start of American history.",
            system="historical",
            spatial_scope="Mesoamerica",
            start_bp=3_199,
            end_bp=2_399,
            precision="century",
            uncertainty_years=100,
            scale_level=5,
            significance_tier=3,
            track_id="humanity",
            pack_ids=("human-history", "classical-states"),
            sources=(
                src(
                    "Conventional archaeological chronology",
                    "Teaching span for the Olmec horizon, roughly 1200–400 BCE. Individual centers rise and fall inside it.",
                    "https://www.britannica.com/topic/Olmec",
                    "A Mesoamerican cultural horizon. Later Maya and Mexica histories are not children of a single Olmec state in this seed.",
                ),
            ),
            aliases=("Olmec",),
            tags=("mesoamerica", "classical"),
        ),
        PeriodSeed(
            id="western-roman-empire",
            title="Western Roman Empire",
            summary="Conventional political span from the settlement of Augustus in 27 BCE to the deposition of Romulus Augustulus in 476 CE. On this clock that is 2,026 to 1,524 years before 2000 CE: 502 years.",
            system="historical",
            spatial_scope="Mediterranean",
            start_bp=2_026,
            end_bp=1_524,
            precision="year",
            uncertainty_years=20,
            scale_level=5,
            significance_tier=2,
            track_id="humanity",
            pack_ids=("human-history", "classical-states"),
            sources=(
                src(
                    "Conventional political periodization",
                    "27 BCE is the year of Augustus's constitutional settlement; 476 CE is the deposition of the last western emperor. Conversion: a BCE year Y is 1999 + Y years before 2000 CE; a CE year Y is 2000 − Y.",
                    "https://www.britannica.com/place/Roman-Empire",
                    "A classroom definition of one Mediterranean state. It is not the only polity of those centuries, and the eastern empire continued.",
                ),
            ),
            perspective_notes="The ±20 years marks the argument over when the Empire begins (Actium in 31 BCE is another choice), not doubt about the arithmetic. Pair this with the Han dynasty before narrating Rome versus the dinosaurs as if Rome were the human present.",
            aliases=("Roman Empire",),
            max_span_bp=5_000_000,
            tags=("rome", "classical"),
        ),
        PeriodSeed(
            id="han-dynasty",
            title="Han dynasty",
            summary="Western and Eastern Han treated as one teaching span, 202 BCE to 220 CE (2,201 to 1,780 years before 2000 CE). A contemporary of the Roman state, not a footnote to it.",
            system="historical",
            spatial_scope="East Asia",
            start_bp=2_201,
            end_bp=1_780,
            precision="year",
            uncertainty_years=1,
            scale_level=5,
            significance_tier=2,
            track_id="humanity",
            pack_ids=("human-history", "classical-states"),
            sources=(
                src(
                    "Conventional political periodization",
                    "202 BCE to 220 CE, including the Wang Mang interval inside one teaching span. 202 BCE is 2,201 years before 2000 CE; 220 CE is 1,780 years before 2000 CE.",
                    "https://www.britannica.com/topic/Han-dynasty",
                    "A Chinese dynastic period. Shown here because it overlaps the Western Roman Empire and is erased by a Rome-only human track.",
                ),
            ),
            perspective_notes="Splitting out Wang Mang (9–23 CE) changes the edges by years, not the comparison with deep time.",
            aliases=("Han",),
            max_span_bp=5_000_000,
            tags=("han", "classical"),
        ),
        PeriodSeed(
            id="aksumite-kingdom",
            title="Aksumite kingdom",
            summary="Teaching span for the kingdom of Aksum, about 100–940 CE (1,900 to 1,060 years before 2000 CE), on the Horn of Africa and the Red Sea. A contemporary of the later Roman state and a minting power in its own right.",
            system="historical",
            spatial_scope="Horn of Africa",
            start_bp=1_900,
            end_bp=1_060,
            precision="century",
            uncertainty_years=50,
            scale_level=5,
            significance_tier=3,
            track_id="humanity",
            pack_ids=("human-history", "classical-states"),
            sources=(
                src(
                    "Conventional political periodization",
                    "Classroom envelopes place Aksum's rise near the 1st century CE and its fading as a Red Sea power in the 10th. The edges are not a single coronation and a single deposition.",
                    "https://www.britannica.com/place/Aksum-ancient-kingdom",
                    "A Horn of Africa state. Included so the Roman centuries are not the only African story, and not the only story.",
                ),
            ),
            perspective_notes="The ±50 years sits on both edges. Do not narrate Aksum as a Roman province.",
            aliases=("Aksum", "Axum"),
            tags=("aksum", "classical"),
        ),
        PeriodSeed(
            id="mali-empire",
            title="Mali Empire",
            summary="Teaching span from the rise associated with Sundiata, about 1235 CE, to a faded imperial authority around 1600 CE (765 to 400 years before 2000 CE). A West African empire on the Niger and the Saharan trade.",
            system="historical",
            spatial_scope="West Africa",
            start_bp=765,
            end_bp=400,
            precision="year",
            uncertainty_years=30,
            scale_level=5,
            significance_tier=3,
            track_id="humanity",
            pack_ids=("human-history",),
            sources=(
                src(
                    "Conventional political periodization",
                    "1235 CE is the traditional date tied to Sundiata. The later bound, 1600 CE, is a round close after a long decline, not a single day the empire ended. 1235 CE is 765 years before 2000 CE.",
                    "https://www.britannica.com/place/Mali-historical-empire-Africa",
                    "A West African empire. Mansa Musa's 1324 pilgrimage is inside this span and is not the whole span.",
                ),
            ),
            perspective_notes="The end is a fade. ±30 years does not capture every argument about the early 13th century, and it should not be spoken as a day.",
            aliases=("Mali",),
            tags=("mali", "states"),
        ),
        PeriodSeed(
            id="cahokia",
            title="Cahokia",
            summary="Mississippian city at Cahokia, about 1050–1350 CE (950 to 650 years before 2000 CE), in the American Bottom near the modern Mississippi-Missouri confluence. A city with mounds, plazas, and a wide regional influence.",
            system="historical",
            spatial_scope="North America",
            start_bp=950,
            end_bp=650,
            precision="century",
            uncertainty_years=50,
            scale_level=5,
            significance_tier=3,
            track_id="humanity",
            pack_ids=("human-history",),
            sources=(
                src(
                    "Conventional archaeological chronology",
                    "The Lohmann-phase beginning of the Cahokia city is commonly placed near 1050 CE, with the urban center much reduced by about 1350 CE. Neighborhoods and the wider Mississippian world are not this one site.",
                    "https://whc.unesco.org/en/list/198/",
                    "A North American city. Not a lost tribe, and not a footnote to a later European map.",
                ),
            ),
            perspective_notes="The bounds are an archaeological envelope for the city, not a dynasty's reign.",
            tags=("cahokia", "mississippian"),
        ),
        PeriodSeed(
            id="inca-empire",
            title="Inca Empire",
            summary="Conventional imperial span from Pachacuti's expansion, traditionally 1438 CE, to the capture of Atahualpa in 1533 CE (562 to 467 years before 2000 CE). One Andean empire. It is not the beginning of Andean civilization.",
            system="historical",
            spatial_scope="Andes",
            start_bp=562,
            end_bp=467,
            precision="year",
            uncertainty_years=10,
            scale_level=5,
            significance_tier=3,
            track_id="humanity",
            pack_ids=("human-history",),
            sources=(
                src(
                    "Conventional political periodization",
                    "1438 CE is the traditional date for Pachacuti's succession. 1533 CE is the year Atahualpa was killed. Earlier Andean states, including Wari and Tiwanaku, are outside this item on purpose.",
                    "https://www.britannica.com/topic/Inca",
                    "An Andean empire. The 1533 edge is a Spanish political marker, not the end of Andean society.",
                ),
            ),
            perspective_notes="Do not let this short imperial span stand in for the Andes. The ±10 years is the argument about the traditional start, not about 1533.",
            aliases=("Tawantinsuyu",),
            tags=("andes", "inca"),
        ),
        PeriodSeed(
            id="early-industrialization",
            title="Early industrialization",
            summary="Textbook span for coal, mechanized spinning, and the factory system in parts of Britain, about 1760–1840 CE (240 to 160 years before 2000 CE). A regional transformation with global consequences, not a switch the whole species threw.",
            system="historical",
            spatial_scope="northwestern Europe",
            start_bp=240,
            end_bp=160,
            precision="year",
            uncertainty_years=20,
            scale_level=5,
            significance_tier=3,
            track_id="humanity",
            pack_ids=("human-history",),
            sources=(
                src(
                    "Conventional economic periodization",
                    "1760–1840 CE is a classroom window for the first industrial takeoff in Britain. Other regions industrialize on other clocks, and hand production does not stop in 1840.",
                    "https://www.britannica.com/event/Industrial-Revolution",
                    "A northwestern European story that is often told as if it were the modern world arriving everywhere.",
                ),
            ),
            perspective_notes="The ±20 years marks the argument over when to start the window. Do not narrate it as the year the past ended.",
            aliases=("Industrial Revolution",),
            tags=("industrial", "modern"),
        ),
    )
    events = (
        EventSeed(
            id="big-bang",
            title="Age of the universe",
            summary="Planck 2018 base-ΛCDM fit that includes baryon acoustic oscillations: 13.787 ± 0.020 billion years. This is a model age for the expansion, not a laboratory timestamp of an explosion.",
            domain="cosmological",
            region="observable universe",
            start_bp=13_787_000_000,
            end_bp=13_787_000_000,
            precision="ga",
            uncertainty_years=20_000_000,
            scale_level=0,
            significance_tier=1,
            track_id="cosmos",
            pack_ids=("cosmic",),
            sources=(
                src(
                    "Planck 2018 results. VI. Cosmological parameters",
                    "Planck Collaboration 2018, Astronomy & Astrophysics 641, A6 (2020). Age 13.787 ± 0.020 Gyr is the TT,TE,EE+lowE+lensing+BAO column.",
                    PLANCK,
                    "One cosmological model. The same paper's Planck-only column is 13.797 ± 0.023 Gyr.",
                ),
            ),
            perspective_notes="The local Hubble tension can move this age. Speak the uncertainty. Do not narrate 13.787 as an exact instant.",
            aliases=("Big Bang", "age of the universe"),
            min_span_bp=100_000_000,
            max_span_bp=20_000_000_000,
            tags=("cosmology", "anchor"),
        ),
        EventSeed(
            id="last-scattering",
            title="Last scattering",
            summary="The cosmic microwave background formed about 380,000 years after the Big Bang, when the universe became transparent. The absolute date inherits the uncertainty on the age of the universe.",
            domain="cosmological",
            region="observable universe",
            start_bp=13_786_620_000,
            end_bp=13_786_620_000,
            precision="ga",
            uncertainty_years=20_000_000,
            scale_level=1,
            significance_tier=2,
            track_id="cosmos",
            pack_ids=("cosmic",),
            parent_id="big-bang",
            sources=(
                src(
                    "Planck 2018 results. VI. Cosmological parameters",
                    "Planck Collaboration 2018. The paper describes the last-scattering surface at about 380,000 years after the Big Bang.",
                    PLANCK,
                ),
            ),
            aliases=("cosmic microwave background", "recombination"),
            tags=("cosmology",),
        ),
        EventSeed(
            id="first-stars",
            title="First stars",
            summary="A teaching mark for the first starlight, placed 200 million years after the age-of-the-universe anchor. Population III stars are thought to form somewhere in a window of order 100 million years, not on a known afternoon.",
            domain="cosmological",
            region="observable universe",
            start_bp=13_587_000_000,
            end_bp=13_587_000_000,
            precision="ga",
            uncertainty_years=100_000_000,
            scale_level=1,
            significance_tier=2,
            track_id="cosmos",
            pack_ids=("cosmic",),
            parent_id="big-bang",
            sources=(
                src(
                    "Teaching mark for cosmic dawn",
                    "The 200-million-year offset from the Planck 2018 age is a round center for a wide theoretical window. It is not a detection of one star.",
                    "https://science.nasa.gov/universe/overview/",
                    "A cosmological model mark. Surveys of early galaxies keep moving the observational edge.",
                ),
            ),
            perspective_notes="Speak the 100-million-year half-width. Do not narrate a first sunrise.",
            tags=("cosmology",),
        ),
        EventSeed(
            id="solar-system-forms",
            title="Oldest Solar System solids",
            summary="Calcium–aluminium-rich inclusions, the oldest dated solids in the Solar System, cluster near 4.567 billion years. This anchor marks the start of the solid record, not a single grain.",
            domain="planetary",
            region="Solar System",
            start_bp=4_567_000_000,
            end_bp=4_567_000_000,
            precision="ga",
            uncertainty_years=2_000_000,
            scale_level=1,
            significance_tier=2,
            track_id="earth",
            pack_ids=("earth-system",),
            sources=(
                src(
                    "Conventional CAI age",
                    "Meteoritic calcium–aluminium-rich inclusions are commonly dated near 4.567 Ga. Individual grains differ at the sub-million-year level; the uncertainty here covers that spread.",
                    "https://www.science.org/doi/10.1126/science.1226919",
                ),
            ),
            perspective_notes="A consensus anchor for teaching. Finer meteorite chronology is tighter than this half-width and is not what the mark should claim.",
            aliases=("formation of the Solar System",),
            tags=("planetary",),
        ),
        EventSeed(
            id="earth-forms",
            title="Earth forms",
            summary="Conventional age of the Earth, 4.54 ± 0.05 billion years, from the oldest terrestrial minerals and meteoritic material.",
            domain="planetary",
            region="Earth",
            start_bp=4_540_000_000,
            end_bp=4_540_000_000,
            precision="ga",
            uncertainty_years=50_000_000,
            scale_level=2,
            significance_tier=1,
            track_id="earth",
            pack_ids=("earth-system",),
            parent_id="solar-system-forms",
            sources=(
                src(
                    "Age of the Earth",
                    "The widely used planetary age 4.54 ± 0.05 Ga. Accretion was a process, not a birthday.",
                    "https://pubs.usgs.gov/gip/geotime/age.html",
                ),
            ),
            aliases=("accretion of Earth",),
            tags=("planetary", "anchor"),
        ),
        EventSeed(
            id="end-permian",
            title="End-Permian extinction",
            summary="The Permian–Triassic boundary on the ICS chart, 251.902 ± 0.024 Ma. The largest extinction in the animal fossil record.",
            domain="biological",
            region="Earth",
            start_bp=251_902_000,
            end_bp=251_902_000,
            precision="ma",
            uncertainty_years=24_000,
            scale_level=3,
            significance_tier=2,
            track_id="life",
            pack_ids=("life",),
            parent_id="phanerozoic",
            sources=(
                src(
                    "International Chronostratigraphic Chart",
                    "ICS chart prints the Permian–Triassic boundary at 251.902 ± 0.024 Ma.",
                    ICS,
                ),
            ),
            tags=("extinction",),
        ),
        EventSeed(
            id="kpg-extinction",
            title="Cretaceous–Paleogene extinction",
            summary="The K–Pg boundary on the ICS chart, printed at 66.00 Ma. Non-avian dinosaurs end here. The uncertainty is a conservative 100,000 years around that printed age.",
            domain="biological",
            region="Earth",
            start_bp=66_000_000,
            end_bp=66_000_000,
            precision="ma",
            uncertainty_years=100_000,
            scale_level=3,
            significance_tier=1,
            track_id="life",
            pack_ids=("life", "dinosaurs"),
            parent_id="phanerozoic",
            sources=(
                src(
                    "International Chronostratigraphic Chart",
                    "ICS chart prints the base of the Paleogene, the K–Pg boundary, at 66.00 Ma.",
                    ICS,
                ),
            ),
            aliases=("K–Pg", "end-Cretaceous"),
            tags=("extinction", "anchor"),
        ),
        EventSeed(
            id="columbian-exchange",
            title="Columbian exchange",
            summary="Marker at 1492 CE (508 years before 2000 CE) for the sustained biological and political exchange that followed European landings in the Americas. The exchange is a process. This point is the conventional start people already know, not a complete history of either shore.",
            domain="historical",
            region="Atlantic world",
            start_bp=508,
            end_bp=508,
            precision="year",
            uncertainty_years=1,
            scale_level=5,
            significance_tier=3,
            track_id="humanity",
            pack_ids=("human-history",),
            sources=(
                src(
                    "Conventional historical marker",
                    "1492 CE is 508 years before 2000 CE. The year is the first Columbus landing, used here only as the familiar edge of a longer exchange of people, crops, animals, and disease.",
                    "https://www.britannica.com/event/Columbian-exchange",
                    "A European voyage. American polities in this seed — Olmec, Cahokia, Inca — are not footnotes to it.",
                ),
            ),
            perspective_notes="Do not narrate 1492 as the beginning of the Americas. The uncertainty of one year is about the marker, not about the centuries of exchange after it.",
            tags=("exchange", "modern"),
        ),
        EventSeed(
            id="second-world-war-ends",
            title="End of the Second World War",
            summary="1945 CE (55 years before 2000 CE). The war's endings differ by theater: Germany in May, Japan in September. Spoken here as one year, with that split inside the uncertainty.",
            domain="historical",
            region="multiple regions",
            start_bp=55,
            end_bp=55,
            precision="year",
            uncertainty_years=1,
            scale_level=5,
            significance_tier=3,
            track_id="humanity",
            pack_ids=("human-history",),
            sources=(
                src(
                    "Conventional historical marker",
                    "1945 CE is 55 years before 2000 CE. The European instrument of surrender and the Pacific surrender are months apart, so the mark is the year, not a day.",
                    "https://www.britannica.com/event/World-War-II",
                    "A global war fought in Asia, the Pacific, Africa, and Europe. Not a European epilogue.",
                ),
            ),
            perspective_notes="The ±1 year covers the gap between theaters. Do not place the whole war in one capital.",
            tags=("war", "modern"),
        ),
    )
    presets = (
        PresetSeed(
            id="big-bang-to-present",
            title="Big Bang to the present",
            summary="Log scale from 14 billion years before 2000 CE to the year 2000. The question is where later history sits, not how long the last century feels.",
            start_bp=14_000_000_000,
            end_bp=0,
            scale_mode="log",
            focus_bp=315_000,
        ),
        PresetSeed(
            id="dinosaurs-and-empires",
            title="Dinosaurs and empires",
            summary="Linear scale from 250 million years ago to the year 2000, so the Stegosaurus-to-T. rex gap stays visibly longer than T. rex-to-present and a 502-year empire stays a hairline.",
            start_bp=250_000_000,
            end_bp=0,
            scale_mode="linear",
            focus_bp=67_000_000,
        ),
        PresetSeed(
            id="holocene-worlds",
            title="Holocene worlds",
            summary="Linear Holocene, 12,000 years before 2000 CE to the year 2000. Cultivation and writing are parallel regional histories.",
            start_bp=12_000,
            end_bp=0,
            scale_mode="linear",
            focus_bp=5_399,
            pack_ids=("human-history", "earth-system"),
        ),
        PresetSeed(
            id="classical-states",
            title="States of the classical world",
            summary="Linear view from 300 BCE to 500 CE. The Western Roman Empire beside the Han dynasty, with room for Aksum.",
            start_bp=2_299,
            end_bp=1_500,
            scale_mode="linear",
            focus_bp=1_775,
            pack_ids=("classical-states", "human-history"),
        ),
    )
    comparisons = (
        ComparisonSeed(
            id="stegosaurus-to-trex-vs-present",
            label="Stegosaurus to T. rex, and T. rex to the present",
            note="Using the bounds in this seed: 80 million years separate the end of Stegosaurus (148 Ma) from the start of T. rex (68 Ma). 66 million years separate the end of T. rex (66 Ma) from the year 2000. T. rex is closer to us than to Stegosaurus. A log axis hides that inequality.",
            spans=(
                {
                    "label": "Stegosaurus to T. rex",
                    "start_bp": 148_000_000,
                    "end_bp": 68_000_000,
                    "item_ids": ["stegosaurus", "tyrannosaurus-rex"],
                },
                {
                    "label": "T. rex to the year 2000",
                    "start_bp": 66_000_000,
                    "end_bp": 0,
                    "item_ids": ["tyrannosaurus-rex"],
                },
            ),
        ),
        ComparisonSeed(
            id="dinosaur-span-vs-roman-empire",
            label="Dinosaur span beside the Roman Empire",
            note="Non-avian dinosaurs in this seed run from 233.23 Ma to 66.00 Ma: 167.23 million years. The Western Roman Empire runs 502 years. The dinosaur span is on the order of 300,000 times longer. Linear scale is what makes the empire a hairline.",
            spans=(
                {
                    "label": "Non-avian dinosaurs",
                    "start_bp": 233_230_000,
                    "end_bp": 66_000_000,
                    "item_ids": ["non-avian-dinosaurs"],
                },
                {
                    "label": "Western Roman Empire",
                    "start_bp": 2_026,
                    "end_bp": 1_524,
                    "item_ids": ["western-roman-empire"],
                },
            ),
        ),
    )
    from open_epoch_api.seed_balanced import (
        extra_comparisons,
        extra_events,
        extra_periods,
        extra_presets,
    )

    return Catalog(
        periods=periods + extra_periods(),
        events=events + extra_events(),
        presets=presets + extra_presets(),
        comparisons=comparisons + extra_comparisons(),
    )
