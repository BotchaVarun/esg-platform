# Ingestion Source Format Research & Data Parameters

This document details the standard formats, business rules, and technical specifications of the target ingestion systems.

---

## 1. SAP ERP Procurement Export

* **Researched Real-World Format**: Flat-file exports from transactions like `ME2N` (Purchase Orders) or `MB51` (Material Documents).
* **What Was Learned**:
  * SAP columns often use localized headers (e.g., `Menge` for quantity, `Buchungsdatum` or `Erfassungsdatum` for dates).
  * Date formats vary depending on client locale (European plants default to `DD.MM.YYYY`, while global databases use `YYYY-MM-DD`).
  * Procurement values often use custom plant codes (e.g., `PL-041`) and vary in units (e.g., `gallons`, `liters`, `barrels`).
* **Sample Data and Why**:
  * Sample files (such as `sap_fuel_procurement.csv`) use standardized headers mapped to SAP outputs. They contain localized gallons and liters to test unit normalizations and include invalid plant codes to verify isolation rules.
* **What Would Break in a Real Deployment**:
  * Unmapped custom units (e.g., metric tonnes of fuel where densities are unknown) or unnotified changes to localized SAP column settings would break the parser configuration.

---

## 2. Utility Electricity Portals

* **Researched Real-World Format**: Green Button standard XML/CSV files or digital billing portals scraper exports (e.g., PG&E or National Grid summaries).
* **What Was Learned**:
  * Billing cycles are rarely calendar-aligned, frequently crossing month boundaries (e.g., Jan 14 to Feb 12).
  * Electricity is recorded in either `MWh` or `kWh`, requiring unified conversion.
  * Duplicate or overlapping billing cycles represent the main user errors.
* **Sample Data and Why**:
  * Sample file `utility_electricity.csv` is designed with overlapping dates and extreme consumption spikes (e.g., $>3\times$ historical average) to verify that the validation layer flags anomalies as `SUSPICIOUS` instead of throwing a hard error.
* **What Would Break in a Real Deployment**:
  * Mid-cycle changes in utility tariff rates or meter swaps that result in two different meters operating under the same utility account simultaneously would break simple start/end validation rules.

---

## 3. Corporate Travel Systems (Concur/Navan)

* **Researched Real-World Format**: REST API transaction feeds returning JSON arrays (e.g., SAP Concur Travel v4 or Navan Booking API payloads).
* **What Was Learned**:
  * Travel records often lack flight distances, providing only IATA airport codes (e.g., `From: JFK, To: CDG`).
  * Emission factors are heavily dependent on cabin class multipliers ($1.5\times$ for Business, $2.0\times$ for First Class) due to seat footprint densities.
* **Sample Data and Why**:
  * Sample file `corporate_travel.json` contains airport-code pairs with missing distances to test the Haversine estimation calculations and includes invalid cabin classes to verify fallback multipliers.
* **What Would Break in a Real Deployment**:
  * Missing coordinates for newly added or obscure regional IATA airport codes would fail the Haversine distance calculator lookup and require manual database overrides.
