from fastapi import APIRouter
from models import FilterOptions

router = APIRouter(prefix="/api", tags=["Filters"])

# Used when a paper's abstract does not say which plant part was studied.
UNSPECIFIED_PART = "Part Not Specified"

STANDARD_PLANT_PARTS = [
    "Leaf",
    "Root",
    "Bark",
    "Seed",
    "Flower",
    "Stem",
    "Fruit",
    "Rhizome",
    "Aerial Parts",
    "Bulb",
    "Resin",
    "Whole Plant",
    UNSPECIFIED_PART,
]

STANDARD_BIOACTIVITIES = [
    "Antioxidant",
    "Anti-inflammatory",
    "Antimicrobial",
    "Antibacterial",
    "Antifungal",
    "Antiviral",
    "Neuroprotective",
    "Hepatoprotective",
    "Anticancer / Cytotoxic",
    "Analgesic",
    "Antidiabetic",
    "Cardioprotective",
    "Immunomodulatory",
    "Gastroprotective",
    "Anxiolytic / Sedative",
    "Wound Healing",
    "Antiallergic",
    "Antihypertensive",
    "Hypolipidemic",
]


@router.get("/filters", response_model=FilterOptions)
async def get_filter_options():
    """Returns available tissue filter options and bioactivity categories."""
    return FilterOptions(
        plant_parts=STANDARD_PLANT_PARTS,
        bioactivities=STANDARD_BIOACTIVITIES
    )
