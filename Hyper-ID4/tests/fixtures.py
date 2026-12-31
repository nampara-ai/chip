CUSTOM_PROGRAMS = [
    ("gcd(12,9)", "99 A4 9C A8 29 D6 E3 24 FB 21 F9 C0 F0", 30),
    ("add8(0x9B+0x47)", "97 A4 9B 11 C0 90 E2 F2 91 A8 94 A4 99 11 12 C1 F0", 18),
    ("mul(3*5)", "93 A4 95 A8 90 8A E2 F2 11 75 3A D2 F9 C0 F0", 30),
    ("popcount(0xB)", "9B A4 91 A8 90 85 E2 F2 12 35 D2 FA C0 F0", 35),
    (
        "sort4([9,2,13,5])",
        "99 C0 92 C1 9D C2 95 C3 "
        "B0 A4 B1 A8 29 E4 C0 A1 C1 "
        "B2 A4 B3 A8 29 E4 C2 A1 C3 "
        "B0 A4 B2 A8 29 E4 C0 A1 C2 "
        "B1 A4 B3 A8 29 E4 C1 A1 C3 "
        "B1 A4 B2 A8 29 E4 C1 A1 C2 F0",
        55,
    ),
]
