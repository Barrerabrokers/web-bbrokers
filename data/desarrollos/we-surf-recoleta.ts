import "server-only";

// Fuente: Fichas_WeSurf_Recoleta_Barrera_Brokers.xlsx y lista Junio 2026.
// Moneda no especificada; se asume USD. Confirmar vigencia. No recalcular superficies.
// Tipología corregida a PH por superficies y por edificio 11 pisos + PH, confirmar con desarrolladora
export const weSurfUnits = [
  {
    "number": "1B",
    "floor": 1,
    "covered": 39.67,
    "balcony": 2.5,
    "amenities": 2.11,
    "own": 42.2,
    "total": 44.3,
    "price": 135000,
    "priceM2": 3047.4,
    "render": 1,
    "typology": "Dos ambientes libres",
    "status": "Disponible"
  },
  {
    "number": "2B",
    "floor": 2,
    "covered": 39.67,
    "balcony": 7.96,
    "amenities": 2.38,
    "own": 47.6,
    "total": 50,
    "price": 170000,
    "priceM2": 3400,
    "render": 1,
    "typology": "Dos ambientes libres",
    "status": "Disponible"
  },
  {
    "number": "7B",
    "floor": 7,
    "covered": 39.67,
    "balcony": 7.96,
    "amenities": 2.38,
    "own": 47.6,
    "total": 50,
    "price": 150000,
    "priceM2": 3000,
    "render": 5,
    "typology": "Dos ambientes libres",
    "status": "Disponible"
  },
  {
    "number": "8A",
    "floor": 8,
    "covered": 36,
    "balcony": 8.4,
    "amenities": 2.38,
    "own": 44.4,
    "total": 46.8,
    "price": 142000,
    "priceM2": 3034.19,
    "render": 5,
    "typology": "Dos ambientes libres",
    "status": "Disponible"
  },
  {
    "number": "8B",
    "floor": 8,
    "covered": 40,
    "balcony": 8.06,
    "amenities": 2.38,
    "own": 48.1,
    "total": 50.4,
    "price": 155000,
    "priceM2": 3075.4,
    "render": 2,
    "typology": "Dos ambientes libres",
    "status": "Disponible"
  },
  {
    "number": "10A",
    "floor": 10,
    "covered": 36,
    "balcony": 8,
    "amenities": 2.38,
    "own": 44,
    "total": 46.4,
    "price": 145000,
    "priceM2": 3125,
    "render": 2,
    "typology": "Dos ambientes libres",
    "status": "Disponible"
  },
  {
    "number": "11",
    "floor": 11,
    "covered": 61,
    "balcony": 34.64,
    "amenities": 3.38,
    "own": 95.6,
    "total": 99,
    "price": 366380,
    "priceM2": 3700.81,
    "render": 4,
    "typology": "PH — Penthouse",
    "status": "Disponible"
  }
] as const;
export const weSurfSoldUnits = ["1A", "2A", "3A", "3B", "4A", "4B", "5A", "5B", "6A", "6B", "7A", "9A", "9B", "10B"] as const;
