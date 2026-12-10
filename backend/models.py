from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


class SearchRequest(BaseModel):
    query: str = Field(..., description="Botanical name, common name, or pharmacological target query", min_length=1)
    tissue_filter: Optional[List[str]] = Field(default=None, description="Optional plant parts to filter by")
    bioactivity_filter: Optional[List[str]] = Field(default=None, description="Optional bioactivities to filter by")
    min_confidence: Optional[float] = Field(default=0.0, ge=0.0, le=1.0, description="Minimum extraction confidence score")
    limit: Optional[int] = Field(default=20, ge=1, le=50, description="Maximum number of papers to process")


class PaperRecord(BaseModel):
    id: str = Field(..., description="Unique paper identifier (DOI or PubMed ID or OpenAlex ID or Europe PMC ID)")
    title: str = Field(..., description="Paper title")
    abstract: str = Field(..., description="Paper abstract text")
    doi: Optional[str] = Field(default=None, description="Digital Object Identifier")
    source: str = Field(..., description="Source repository (e.g. 'PubMed', 'OpenAlex', 'Europe PMC')")
    year: Optional[int] = Field(default=None, description="Publication year")
    journal: Optional[str] = Field(default=None, description="Journal or venue name")
    authors: Optional[List[str]] = Field(default_factory=list, description="List of authors")
    url: Optional[str] = Field(default=None, description="Direct URL to paper or landing page")
    is_peer_reviewed: bool = Field(default=True, description="Whether paper is peer-reviewed")


class PhytoExtraction(BaseModel):
    plant_part: str = Field(default="Part Not Specified", description="Identified plant tissue/part")
    bioactivity: List[str] = Field(default_factory=list, description="Pharmacological bioactivities")
    bioactive_compounds: List[str] = Field(default_factory=list, description="Extracted phytochemical compounds")
    confidence_score: float = Field(default=0.8, ge=0.0, le=1.0, description="Extraction confidence score")
    extraction_method: str = Field(default="llm", description="Method used ('gpt-4o-mini' or 'nlp-heuristic')")
    mechanisms_of_action: Optional[List[str]] = Field(default_factory=list, description="Mechanisms of action mentioned in abstract")
    extract_type: Optional[str] = Field(default=None, description="Type of extract used")


class PaperExtraction(BaseModel):
    paper: PaperRecord
    extraction: PhytoExtraction


class CompoundDetail(BaseModel):
    name: str
    cid: Optional[int] = None
    molecular_formula: Optional[str] = None
    molecular_weight: Optional[float] = None
    iupac_name: Optional[str] = None
    smiles: Optional[str] = None
    image_url: Optional[str] = None
    pubchem_url: Optional[str] = None


class PlantCard(BaseModel):
    id: str = Field(..., description="Unique card ID based on plant and tissue")
    plant_name: str = Field(..., description="Plant species or common name")
    plant_part: str = Field(..., description="Tissue / plant part")
    bioactivities: List[str] = Field(default_factory=list, description="Aggregated unique bioactivities")
    bioactive_compounds: List[str] = Field(default_factory=list, description="Aggregated unique compounds")
    compound_details: Optional[List[CompoundDetail]] = Field(default_factory=list, description="Enriched chemical compound metadata from PubChem")
    confidence_score: float = Field(..., ge=0.0, le=1.0, description="Average confidence score across supporting papers")
    paper_count: int = Field(default=1, description="Number of supporting papers")
    papers: List[PaperExtraction] = Field(default_factory=list, description="Detailed supporting papers and extractions")
    extract_types: List[str] = Field(default_factory=list, description="Types of extracts tested (essential oil, ethanol, etc.)")
    primary_mechanisms: List[str] = Field(default_factory=list, description="Primary pharmacological mechanisms reported")


class FilterOptions(BaseModel):
    plant_parts: List[str]
    bioactivities: List[str]


class VernacularName(BaseModel):
    name: str
    language: Optional[str] = Field(default=None, description="ISO 639-3 language code, e.g. 'eng', 'yor'")


class TaxonInfo(BaseModel):
    matched_name: str = Field(..., description="Scientific name GBIF matched the query to")
    accepted_name: str = Field(..., description="Currently accepted scientific name")
    authorship: Optional[str] = None
    family: Optional[str] = None
    rank: Optional[str] = None
    is_synonym: bool = Field(default=False, description="True if the searched name is a synonym of accepted_name")
    common_name: Optional[str] = Field(default=None, description="Most widely used English name")
    vernacular_names: List[VernacularName] = Field(default_factory=list)
    gbif_key: Optional[int] = None
    gbif_url: Optional[str] = None


class SearchResponse(BaseModel):
    query: str
    total_papers_found: int
    total_cards: int
    cards: List[PlantCard]
    filters_available: FilterOptions
    execution_time_ms: float
    cached: bool = False
    extraction_engine: str = "gpt-4o-mini"
    taxon: Optional[TaxonInfo] = Field(default=None, description="Names from GBIF, if the plant was found there")


class HealthResponse(BaseModel):
    status: str = "ok"
    version: str = "1.0.0"
    llm_configured: bool
    service: str = "BotanicAI Backend"
