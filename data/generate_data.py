"""Reproducible generator for TrackETA SIMULATED DEMO DATA.

Generates internally consistent CSV datasets:
- data/sample_stations.csv
- data/sample_trains.csv
- data/historical_delays.csv

IMPORTANT: All data is simulated for hackathon demonstration and does NOT
represent real-time or official Indian Railways records.
"""

from __future__ import annotations

import csv
import math
from datetime import datetime, timedelta
from pathlib import Path
import random

DATA_DIR = Path(__file__).resolve().parent
SEED = 42

STATIONS = [
    {"station_code": "MMCT", "station_name": "Mumbai Central", "city": "Mumbai", "state": "Maharashtra", "latitude": 18.9690, "longitude": 72.8194, "zone": "WR"},
    {"station_code": "BVI", "station_name": "Borivali", "city": "Mumbai", "state": "Maharashtra", "latitude": 19.2288, "longitude": 72.8567, "zone": "WR"},
    {"station_code": "VAPI", "station_name": "Vapi", "city": "Vapi", "state": "Gujarat", "latitude": 20.3735, "longitude": 72.9083, "zone": "WR"},
    {"station_code": "ST", "station_name": "Surat", "city": "Surat", "state": "Gujarat", "latitude": 21.2049, "longitude": 72.8408, "zone": "WR"},
    {"station_code": "BRC", "station_name": "Vadodara Junction", "city": "Vadodara", "state": "Gujarat", "latitude": 22.3106, "longitude": 73.1806, "zone": "WR"},
    {"station_code": "ADI", "station_name": "Ahmedabad Junction", "city": "Ahmedabad", "state": "Gujarat", "latitude": 23.0265, "longitude": 72.6010, "zone": "WR"},
    {"station_code": "RTM", "station_name": "Ratlam Junction", "city": "Ratlam", "state": "Madhya Pradesh", "latitude": 23.3342, "longitude": 75.0419, "zone": "WR"},
    {"station_code": "NAD", "station_name": "Nagda Junction", "city": "Nagda", "state": "Madhya Pradesh", "latitude": 23.4573, "longitude": 75.4190, "zone": "WR"},
    {"station_code": "KOTA", "station_name": "Kota Junction", "city": "Kota", "state": "Rajasthan", "latitude": 25.2233, "longitude": 75.8800, "zone": "WCR"},
    {"station_code": "SWM", "station_name": "Sawai Madhopur", "city": "Sawai Madhopur", "state": "Rajasthan", "latitude": 26.0173, "longitude": 76.3578, "zone": "WCR"},
    {"station_code": "JP", "station_name": "Jaipur Junction", "city": "Jaipur", "state": "Rajasthan", "latitude": 26.9196, "longitude": 75.7878, "zone": "NWR"},
    {"station_code": "AWR", "station_name": "Alwar Junction", "city": "Alwar", "state": "Rajasthan", "latitude": 27.5530, "longitude": 76.6346, "zone": "NWR"},
    {"station_code": "MTJ", "station_name": "Mathura Junction", "city": "Mathura", "state": "Uttar Pradesh", "latitude": 27.4924, "longitude": 77.6737, "zone": "NCR"},
    {"station_code": "GGN", "station_name": "Gurgaon", "city": "Gurugram", "state": "Haryana", "latitude": 28.4900, "longitude": 77.0110, "zone": "NR"},
    {"station_code": "NZM", "station_name": "Hazrat Nizamuddin", "city": "New Delhi", "state": "Delhi", "latitude": 28.5877, "longitude": 77.2506, "zone": "NR"},
    {"station_code": "NDLS", "station_name": "New Delhi", "city": "New Delhi", "state": "Delhi", "latitude": 28.6429, "longitude": 77.2191, "zone": "NR"},
]

STATION_MAP = {s["station_code"]: s for s in STATIONS}

# Each stop: (station_code, cumulative_distance_km, offset_arr_min, halt_min, platform)
TRAINS = [
    {
        "train_number": "12951",
        "train_name": "Mumbai Rajdhani Express",
        "train_type": "Rajdhani",
        "source_code": "MMCT",
        "destination_code": "NDLS",
        "departure_time": "17:00",
        "avg_speed_kmh": 88.0,
        "priority": 1,
        "initial_segment_idx": 3,   # Between BRC and RTM
        "initial_progress": 0.52,
        "initial_delay_min": 2,
        "initial_weather": "Clear",
        "initial_congestion": 0.22,
        "stops": [
            ("MMCT", 0, 0, 0, "1"),
            ("BVI", 30, 26, 2, "4"),
            ("ST", 263, 178, 5, "1"),
            ("BRC", 392, 268, 10, "2"),
            ("RTM", 653, 456, 3, "4"),
            ("KOTA", 920, 646, 10, "1"),
            ("NDLS", 1384, 932, 0, "3"),
        ],
    },
    {
        "train_number": "12952",
        "train_name": "New Delhi Rajdhani Express",
        "train_type": "Rajdhani",
        "source_code": "NDLS",
        "destination_code": "MMCT",
        "departure_time": "16:55",
        "avg_speed_kmh": 87.0,
        "priority": 1,
        "initial_segment_idx": 1,   # Between KOTA and RTM
        "initial_progress": 0.64,
        "initial_delay_min": 14,
        "initial_weather": "Cloudy",
        "initial_congestion": 0.48,
        "stops": [
            ("NDLS", 0, 0, 0, "2"),
            ("KOTA", 464, 285, 10, "2"),
            ("RTM", 731, 475, 3, "5"),
            ("BRC", 992, 665, 10, "1"),
            ("ST", 1121, 755, 5, "2"),
            ("BVI", 1354, 910, 2, "5"),
            ("MMCT", 1384, 945, 0, "1"),
        ],
    },
    {
        "train_number": "22953",
        "train_name": "Gujarat Express",
        "train_type": "Express",
        "source_code": "MMCT",
        "destination_code": "ADI",
        "departure_time": "05:40",
        "avg_speed_kmh": 54.0,
        "priority": 3,
        "initial_segment_idx": 2,   # Between VAPI and ST
        "initial_progress": 0.38,
        "initial_delay_min": 38,
        "initial_weather": "Rain",
        "initial_congestion": 0.82,
        "stops": [
            ("MMCT", 0, 0, 0, "3"),
            ("BVI", 30, 38, 3, "2"),
            ("VAPI", 170, 182, 3, "1"),
            ("ST", 263, 286, 8, "3"),
            ("BRC", 392, 422, 5, "4"),
            ("ADI", 492, 540, 0, "5"),
        ],
    },
    {
        "train_number": "12009",
        "train_name": "Shatabdi Express",
        "train_type": "Shatabdi",
        "source_code": "MMCT",
        "destination_code": "ADI",
        "departure_time": "06:25",
        "avg_speed_kmh": 78.0,
        "priority": 1,
        "initial_segment_idx": 3,   # Between ST and BRC
        "initial_progress": 0.71,
        "initial_delay_min": 0,
        "initial_weather": "Clear",
        "initial_congestion": 0.18,
        "stops": [
            ("MMCT", 0, 0, 0, "2"),
            ("BVI", 30, 26, 2, "3"),
            ("VAPI", 170, 128, 2, "2"),
            ("ST", 263, 198, 5, "1"),
            ("BRC", 392, 294, 5, "1"),
            ("ADI", 492, 378, 0, "2"),
        ],
    },
    {
        "train_number": "12015",
        "train_name": "Jaipur–Delhi Shatabdi Express",
        "train_type": "Shatabdi",
        "source_code": "JP",
        "destination_code": "NDLS",
        "departure_time": "17:45",
        "avg_speed_kmh": 72.0,
        "priority": 1,
        "initial_segment_idx": 0,   # Between JP and AWR
        "initial_progress": 0.45,
        "initial_delay_min": 3,
        "initial_weather": "Haze",
        "initial_congestion": 0.25,
        "stops": [
            ("JP", 0, 0, 0, "1"),
            ("AWR", 151, 122, 3, "1"),
            ("GGN", 277, 224, 2, "2"),
            ("NDLS", 308, 265, 0, "1"),
        ],
    },
    {
        "train_number": "12955",
        "train_name": "Mumbai–Jaipur Superfast",
        "train_type": "Superfast",
        "source_code": "MMCT",
        "destination_code": "JP",
        "departure_time": "19:05",
        "avg_speed_kmh": 68.0,
        "priority": 2,
        "initial_segment_idx": 4,   # Between RTM and NAD
        "initial_progress": 0.35,
        "initial_delay_min": 18,
        "initial_weather": "Fog",
        "initial_congestion": 0.56,
        "stops": [
            ("MMCT", 0, 0, 0, "4"),
            ("BVI", 30, 32, 3, "1"),
            ("ST", 263, 226, 5, "4"),
            ("BRC", 392, 338, 10, "3"),
            ("RTM", 653, 560, 10, "2"),
            ("NAD", 694, 608, 3, "1"),
            ("KOTA", 920, 804, 10, "3"),
            ("SWM", 1028, 902, 5, "1"),
            ("JP", 1162, 1030, 0, "2"),
        ],
    },
    {
        "train_number": "12903",
        "train_name": "Golden Temple Mail",
        "train_type": "Mail/Express",
        "source_code": "MMCT",
        "destination_code": "NZM",
        "departure_time": "18:45",
        "avg_speed_kmh": 72.0,
        "priority": 2,
        "initial_segment_idx": 4,   # Between KOTA and MTJ
        "initial_progress": 0.58,
        "initial_delay_min": 52,
        "initial_weather": "Heavy Rain",
        "initial_congestion": 0.89,
        "stops": [
            ("MMCT", 0, 0, 0, "5"),
            ("ST", 263, 222, 5, "2"),
            ("BRC", 392, 332, 8, "5"),
            ("RTM", 653, 558, 5, "3"),
            ("KOTA", 920, 790, 10, "4"),
            ("MTJ", 1244, 1068, 5, "2"),
            ("NZM", 1377, 1180, 0, "4"),
        ],
    },
    {
        "train_number": "12915",
        "train_name": "Ashram Express",
        "train_type": "Superfast",
        "source_code": "ADI",
        "destination_code": "NDLS",
        "departure_time": "19:25",
        "avg_speed_kmh": 69.0,
        "priority": 2,
        "initial_segment_idx": 3,   # Between SWM and JP
        "initial_progress": 0.62,
        "initial_delay_min": 11,
        "initial_weather": "Cloudy",
        "initial_congestion": 0.44,
        "stops": [
            ("ADI", 0, 0, 0, "1"),
            ("BRC", 100, 94, 5, "2"),
            ("RTM", 361, 316, 5, "4"),
            ("KOTA", 628, 548, 8, "1"),
            ("SWM", 736, 646, 3, "2"),
            ("JP", 870, 774, 10, "4"),
            ("AWR", 1021, 902, 3, "2"),
            ("NDLS", 1134, 1018, 0, "6"),
        ],
    },
]

WEATHER_SEVERITY = {
    "Clear": 0.0,
    "Cloudy": 0.12,
    "Haze": 0.25,
    "Fog": 0.62,
    "Rain": 0.55,
    "Heavy Rain": 0.92,
}

# Realistic corridor congestion profiles (simulated baseline)
SECTION_CONGESTION = {
    ("MMCT", "BVI"): 0.72,
    ("BVI", "VAPI"): 0.55,
    ("VAPI", "ST"): 0.61,
    ("BVI", "ST"): 0.58,
    ("ST", "BRC"): 0.52,
    ("BRC", "ADI"): 0.49,
    ("BRC", "RTM"): 0.42,
    ("RTM", "NAD"): 0.46,
    ("RTM", "KOTA"): 0.44,
    ("NAD", "KOTA"): 0.41,
    ("KOTA", "SWM"): 0.36,
    ("KOTA", "MTJ"): 0.64,
    ("KOTA", "NDLS"): 0.62,
    ("SWM", "JP"): 0.38,
    ("JP", "AWR"): 0.35,
    ("AWR", "GGN"): 0.58,
    ("AWR", "NDLS"): 0.60,
    ("GGN", "NDLS"): 0.74,
    ("MTJ", "NZM"): 0.76,
    ("ADI", "BRC"): 0.47,
}


def get_section_congestion(from_code: str, to_code: str) -> float:
    return SECTION_CONGESTION.get(
        (from_code, to_code),
        SECTION_CONGESTION.get((to_code, from_code), 0.45),
    )


def format_hhmm_from_base(base_hhmm: str, offset_min: int) -> tuple[str, int]:
    h, m = map(int, base_hhmm.split(":"))
    total = h * 60 + m + offset_min
    day_offset = total // 1440
    rem = total % 1440
    return f"{rem // 60:02d}:{rem % 60:02d}", day_offset


def write_stations_csv(path: Path) -> None:
    fields = ["station_code", "station_name", "city", "state", "latitude", "longitude", "zone"]
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        writer.writerows(STATIONS)


def write_trains_csv(path: Path) -> None:
    fields = [
        "train_number",
        "train_name",
        "train_type",
        "source_code",
        "destination_code",
        "station_sequence",
        "station_code",
        "station_name",
        "latitude",
        "longitude",
        "distance_from_source_km",
        "scheduled_arrival",
        "scheduled_departure",
        "day_offset",
        "halt_minutes",
        "platform",
        "avg_speed_kmh",
        "priority",
    ]
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        for t in TRAINS:
            for seq, (code, dist_km, arr_off, halt_min, platform) in enumerate(t["stops"], start=1):
                st = STATION_MAP[code]
                sched_arr, arr_day = format_hhmm_from_base(t["departure_time"], arr_off)
                if seq == 1:
                    sched_arr = t["departure_time"]
                dep_off = arr_off + halt_min if seq < len(t["stops"]) else arr_off
                sched_dep, _ = format_hhmm_from_base(t["departure_time"], dep_off)
                writer.writerow({
                    "train_number": t["train_number"],
                    "train_name": t["train_name"],
                    "train_type": t["train_type"],
                    "source_code": t["source_code"],
                    "destination_code": t["destination_code"],
                    "station_sequence": seq,
                    "station_code": code,
                    "station_name": st["station_name"],
                    "latitude": st["latitude"],
                    "longitude": st["longitude"],
                    "distance_from_source_km": dist_km,
                    "scheduled_arrival": sched_arr,
                    "scheduled_departure": sched_dep,
                    "day_offset": arr_day,
                    "halt_minutes": halt_min,
                    "platform": platform,
                    "avg_speed_kmh": t["avg_speed_kmh"],
                    "priority": t["priority"],
                })


def write_historical_delays_csv(path: Path, days: int = 60) -> int:
    rng = random.Random(SEED)
    end_date = datetime(2026, 12, 23).date()
    start_date = end_date - timedelta(days=days - 1)

    fields = [
        "train_number",
        "from_station",
        "to_station",
        "journey_date",
        "day_of_week",
        "scheduled_arrival",
        "actual_arrival",
        "scheduled_travel_time_min",
        "actual_travel_time_min",
        "distance_km",
        "prior_delay_min",
        "arrival_delay_min",
        "train_speed_kmh",
        "weather_condition",
        "weather_severity",
        "congestion_index",
        "speed_restriction_min",
        "operational_delay_min",
        "is_peak_hour",
        "train_priority",
        "data_source",
    ]

    weather_choices = ["Clear", "Cloudy", "Haze", "Fog", "Rain", "Heavy Rain"]
    weather_weights = [0.44, 0.22, 0.12, 0.08, 0.10, 0.04]

    count = 0
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()

        for d_idx in range(days):
            cur_date = start_date + timedelta(days=d_idx)
            dow = cur_date.weekday()
            weekend_factor = 1.12 if dow in (4, 5, 6) else 1.0

            # Train journeys simulated every 2 days for lighter/cleaner ~1,300+ rows,
            # or every day for rich ~2,500 rows. Every day gives great RF training stability.
            for t in TRAINS:
                # Start with realistic origin departure delay
                prior_delay = max(0.0, rng.gauss(2.0, 4.0)) if rng.random() > 0.72 else 0.0
                # Pick a corridor weather regime for the day
                day_weather = rng.choices(weather_choices, weights=weather_weights, k=1)[0]

                stops = t["stops"]
                for i in range(len(stops) - 1):
                    from_code, d1, arr1, halt1, _ = stops[i]
                    to_code, d2, arr2, _, _ = stops[i + 1]
                    distance_km = float(d2 - d1)
                    sched_travel = max(15.0, float(arr2 - (arr1 + halt1)))

                    # Local weather occasionally shifts one notch
                    weather = day_weather if rng.random() < 0.78 else rng.choices(
                        weather_choices, weights=weather_weights, k=1
                    )[0]
                    w_sev = WEATHER_SEVERITY[weather]

                    sched_arr_str, arr_day = format_hhmm_from_base(t["departure_time"], arr2)
                    arr_hour = int(sched_arr_str.split(":")[0])
                    is_peak = 1 if arr_hour in (7, 8, 9, 10, 17, 18, 19, 20, 21) else 0

                    base_cong = get_section_congestion(from_code, to_code)
                    cong = min(
                        1.0,
                        max(
                            0.08,
                            base_cong * weekend_factor
                            + (0.14 if is_peak else -0.05)
                            + rng.uniform(-0.10, 0.12),
                        ),
                    )

                    # Priority trains recover delay slightly better
                    priority_mult = {1: 0.72, 2: 0.96, 3: 1.24}.get(t["priority"], 1.0)
                    speed_restr = round(max(0.0, rng.expovariate(0.32) - 1.2), 1) if rng.random() < 0.28 else 0.0
                    ops_delay = round(max(0.0, rng.gauss(3.5, 2.5)), 1) if rng.random() < (0.16 + 0.14 * cong) else 0.0

                    # Physically grounded delay propagation (with slack recovery when conditions are good)
                    slack_recovery = 2.8 if (t["priority"] == 1 and w_sev < 0.3 and cong < 0.45) else 0.8
                    dist_scale = max(0.45, math.sqrt(distance_km / 180.0))

                    weather_impact = w_sev * 18.0 * dist_scale
                    cong_impact = max(0.0, cong - 0.28) * 20.0 * priority_mult * dist_scale
                    noise = rng.gauss(0.0, 2.4)

                    arrival_delay = max(
                        0.0,
                        round(
                            prior_delay * (0.86 if t["priority"] == 1 else 0.94)
                            + weather_impact
                            + cong_impact
                            + speed_restr
                            + ops_delay
                            + (2.5 if is_peak else 0.0)
                            - slack_recovery
                            + noise,
                            1,
                        ),
                    )
                    # Cap extreme outliers smoothly
                    arrival_delay = min(arrival_delay, 145.0)

                    actual_travel = max(12.0, round(sched_travel + (arrival_delay - prior_delay), 1))
                    avg_speed = round(max(22.0, min(130.0, (distance_km / actual_travel) * 60.0)), 1)

                    sched_dt = datetime.combine(cur_date + timedelta(days=arr_day), datetime.strptime(sched_arr_str, "%H:%M").time())
                    actual_dt = sched_dt + timedelta(minutes=arrival_delay)

                    writer.writerow({
                        "train_number": t["train_number"],
                        "from_station": from_code,
                        "to_station": to_code,
                        "journey_date": cur_date.isoformat(),
                        "day_of_week": dow,
                        "scheduled_arrival": sched_dt.strftime("%Y-%m-%d %H:%M"),
                        "actual_arrival": actual_dt.strftime("%Y-%m-%d %H:%M"),
                        "scheduled_travel_time_min": round(sched_travel, 1),
                        "actual_travel_time_min": actual_travel,
                        "distance_km": round(distance_km, 1),
                        "prior_delay_min": round(prior_delay, 1),
                        "arrival_delay_min": arrival_delay,
                        "train_speed_kmh": avg_speed,
                        "weather_condition": weather,
                        "weather_severity": round(w_sev, 2),
                        "congestion_index": round(cong, 2),
                        "speed_restriction_min": speed_restr,
                        "operational_delay_min": ops_delay,
                        "is_peak_hour": is_peak,
                        "train_priority": t["priority"],
                        "data_source": "SIMULATED_DEMO",
                    })
                    prior_delay = arrival_delay
                    count += 1
    return count


def main() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    stations_path = DATA_DIR / "sample_stations.csv"
    trains_path = DATA_DIR / "sample_trains.csv"
    delays_path = DATA_DIR / "historical_delays.csv"

    write_stations_csv(stations_path)
    write_trains_csv(trains_path)
    rows = write_historical_delays_csv(delays_path, days=60)
    print(f"Generated {len(STATIONS)} stations, {len(TRAINS)} trains, {rows} historical delay records.")


if __name__ == "__main__":
    main()
