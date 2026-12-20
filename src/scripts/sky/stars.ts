/**
 * Real Hipparcos bright star catalog (~140 stars, mag <= 3.1 plus key
 * constellation vertices), B-V color temperature conversion, constellation
 * stick-figure definitions, and horizontal sky projection.
 */

export interface StarEntry {
  id: number;        // Hipparcos catalog ID (HIP)
  raHours: number;   // J2000 Right Ascension in decimal hours [0, 24)
  decDeg: number;    // J2000 Declination in decimal degrees [-90, +90]
  mag: number;       // Visual V magnitude
  bv: number;        // B-V color index
  name?: string;     // Common IAU proper name
}

export interface ProjectedStar {
  id: number;
  name?: string;
  raHours: number;
  decDeg: number;
  mag: number;
  bv: number;
  color: string;
  azimuth: number;   // 0..360 deg CW from North
  altitude: number;  // -90..90 deg
}

export interface ConstellationLine {
  id: string;
  name: string;
  edges: ReadonlyArray<readonly [number, number]>;
}

export interface ProjectedConstellation {
  id: string;
  name: string;
  segments: Array<{
    from: ProjectedStar;
    to: ProjectedStar;
  }>;
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const TWO_PI = Math.PI * 2;

export const BRIGHT_STARS: readonly StarEntry[] = [
  // Brightest stars & named landmarks
  { id: 32349, raHours: 6.7525, decDeg: -16.7161, mag: -1.46, bv: 0.00, name: 'Sirius' },
  { id: 30438, raHours: 6.3992, decDeg: -52.6957, mag: -0.74, bv: 0.15, name: 'Canopus' },
  { id: 71683, raHours: 14.6601, decDeg: -60.8340, mag: -0.01, bv: 0.71, name: 'Rigil Kentaurus' },
  { id: 69673, raHours: 14.2610, decDeg: 19.1824, mag: -0.05, bv: 1.23, name: 'Arcturus' },
  { id: 91262, raHours: 18.6156, decDeg: 38.7837, mag: 0.03, bv: 0.00, name: 'Vega' },
  { id: 24608, raHours: 5.2782, decDeg: 45.9980, mag: 0.08, bv: 0.80, name: 'Capella' },
  { id: 24436, raHours: 5.2423, decDeg: -8.2016, mag: 0.13, bv: -0.03, name: 'Rigel' },
  { id: 37279, raHours: 7.6550, decDeg: 5.2250, mag: 0.34, bv: 0.42, name: 'Procyon' },
  { id: 27989, raHours: 5.9195, decDeg: 7.4071, mag: 0.42, bv: 1.85, name: 'Betelgeuse' },
  { id: 7588, raHours: 1.6286, decDeg: -57.2368, mag: 0.46, bv: -0.16, name: 'Achernar' },
  { id: 68702, raHours: 14.0637, decDeg: -60.3730, mag: 0.61, bv: -0.23, name: 'Hadar' },
  { id: 97649, raHours: 19.8464, decDeg: 8.8683, mag: 0.76, bv: 0.22, name: 'Altair' },
  { id: 60718, raHours: 12.4433, decDeg: -63.0991, mag: 0.76, bv: -0.24, name: 'Acrux' },
  { id: 21421, raHours: 4.5987, decDeg: 16.5093, mag: 0.86, bv: 1.54, name: 'Aldebaran' },
  { id: 80763, raHours: 16.4901, decDeg: -26.4320, mag: 0.96, bv: 1.83, name: 'Antares' },
  { id: 65474, raHours: 13.4199, decDeg: -11.1613, mag: 0.97, bv: -0.23, name: 'Spica' },
  { id: 37826, raHours: 7.7553, decDeg: 28.0262, mag: 1.14, bv: 1.00, name: 'Pollux' },
  { id: 113368, raHours: 22.9608, decDeg: -29.6222, mag: 1.16, bv: 0.09, name: 'Fomalhaut' },
  { id: 102098, raHours: 20.6905, decDeg: 45.2803, mag: 1.25, bv: 0.09, name: 'Deneb' },
  { id: 62434, raHours: 12.7953, decDeg: -59.6888, mag: 1.25, bv: -0.23, name: 'Mimosa' },
  { id: 49669, raHours: 10.1395, decDeg: 11.9672, mag: 1.35, bv: -0.11, name: 'Regulus' },
  { id: 33579, raHours: 6.9771, decDeg: -28.9721, mag: 1.50, bv: -0.21, name: 'Adhara' },
  { id: 36850, raHours: 7.5767, decDeg: 31.8883, mag: 1.58, bv: 0.03, name: 'Castor' },
  { id: 85927, raHours: 17.5601, decDeg: -37.1038, mag: 1.62, bv: -0.22, name: 'Shaula' },
  { id: 61084, raHours: 12.5194, decDeg: -57.1132, mag: 1.63, bv: 1.59, name: 'Gacrux' },
  { id: 25336, raHours: 5.4189, decDeg: 6.3497, mag: 1.64, bv: -0.22, name: 'Bellatrix' },
  { id: 25428, raHours: 5.4382, decDeg: 28.6074, mag: 1.65, bv: -0.13, name: 'Elnath' },
  { id: 45238, raHours: 9.2200, decDeg: -69.7172, mag: 1.67, bv: 0.00, name: 'Miaplacidus' },
  { id: 26311, raHours: 5.6036, decDeg: -1.2019, mag: 1.69, bv: -0.18, name: 'Alnilam' },
  { id: 109268, raHours: 22.1372, decDeg: -46.9610, mag: 1.74, bv: -0.13, name: 'Alnair' },
  { id: 39953, raHours: 8.1589, decDeg: -47.3366, mag: 1.75, bv: -0.22, name: 'Regor' },
  { id: 26727, raHours: 5.6793, decDeg: -1.9426, mag: 1.77, bv: -0.21, name: 'Alnitak' },
  { id: 62956, raHours: 12.9005, decDeg: 55.9598, mag: 1.77, bv: -0.02, name: 'Alioth' },
  { id: 54061, raHours: 11.0621, decDeg: 61.7510, mag: 1.79, bv: 1.07, name: 'Dubhe' },
  { id: 15863, raHours: 3.4054, decDeg: 49.8612, mag: 1.79, bv: 0.48, name: 'Mirfak' },
  { id: 34444, raHours: 7.1399, decDeg: -26.3932, mag: 1.83, bv: 0.67, name: 'Wezen' },
  { id: 90185, raHours: 18.4029, decDeg: -34.3846, mag: 1.85, bv: -0.03, name: 'Kaus Australis' },
  { id: 67301, raHours: 13.7923, decDeg: 49.3133, mag: 1.85, bv: -0.19, name: 'Alkaid' },
  { id: 86228, raHours: 17.6220, decDeg: -42.9978, mag: 1.86, bv: 0.40, name: 'Sargas' },
  { id: 41037, raHours: 8.3752, decDeg: -59.5095, mag: 1.86, bv: 1.28, name: 'Avior' },
  { id: 28360, raHours: 5.9921, decDeg: 44.9474, mag: 1.90, bv: 0.03, name: 'Menkalinan' },
  { id: 82273, raHours: 16.8111, decDeg: -69.0277, mag: 1.91, bv: 1.44, name: 'Atria' },
  { id: 31681, raHours: 6.6285, decDeg: 16.3993, mag: 1.93, bv: 0.00, name: 'Alhena' },
  { id: 100751, raHours: 20.4275, decDeg: -56.7351, mag: 1.94, bv: -0.20, name: 'Peacock' },
  { id: 42913, raHours: 8.7451, decDeg: -54.7088, mag: 1.95, bv: 0.04, name: 'Alsephina' },
  { id: 11767, raHours: 2.5303, decDeg: 89.2641, mag: 1.98, bv: 0.60, name: 'Polaris' },
  { id: 30324, raHours: 6.3783, decDeg: -17.9559, mag: 1.98, bv: -0.24, name: 'Mirzam' },
  { id: 46390, raHours: 9.4598, decDeg: -8.6586, mag: 1.99, bv: 1.44, name: 'Alphard' },
  { id: 9884, raHours: 2.1196, decDeg: 23.4624, mag: 2.01, bv: 1.15, name: 'Hamal' },
  { id: 50583, raHours: 10.3329, decDeg: 19.8415, mag: 2.01, bv: 1.13, name: 'Algieba' },
  { id: 3419, raHours: 0.7265, decDeg: -17.9866, mag: 2.04, bv: 1.02, name: 'Diphda' },
  { id: 65378, raHours: 13.3988, decDeg: 54.9254, mag: 2.04, bv: 0.02, name: 'Mizar' },
  { id: 92855, raHours: 18.9211, decDeg: -26.2967, mag: 2.05, bv: -0.22, name: 'Nunki' },
  { id: 68933, raHours: 14.1114, decDeg: -36.3700, mag: 2.06, bv: 1.01, name: 'Menkent' },
  { id: 5447, raHours: 1.1622, decDeg: 35.6206, mag: 2.07, bv: 1.58, name: 'Mirach' },
  { id: 677, raHours: 0.1398, decDeg: 29.0904, mag: 2.07, bv: -0.11, name: 'Alpheratz' },
  { id: 27366, raHours: 5.7959, decDeg: -9.6696, mag: 2.07, bv: -0.17, name: 'Saiph' },
  { id: 72607, raHours: 14.8451, decDeg: 74.1555, mag: 2.07, bv: 1.47, name: 'Kochab' },
  { id: 86032, raHours: 17.5822, decDeg: 12.5600, mag: 2.08, bv: 0.15, name: 'Rasalhague' },
  { id: 14576, raHours: 3.1361, decDeg: 40.9556, mag: 2.09, bv: -0.05, name: 'Algol' },
  { id: 9640, raHours: 2.0650, decDeg: 42.3297, mag: 2.10, bv: 1.21, name: 'Almach' },
  { id: 57632, raHours: 11.8177, decDeg: 14.5721, mag: 2.14, bv: 0.09, name: 'Denebola' },
  { id: 4427, raHours: 0.9451, decDeg: 60.7167, mag: 2.15, bv: -0.15, name: 'Gamma Cas' },
  { id: 45556, raHours: 9.2848, decDeg: -59.2752, mag: 2.21, bv: 0.18, name: 'Aspidiske' },
  { id: 76267, raHours: 15.5781, decDeg: 26.7147, mag: 2.22, bv: -0.02, name: 'Alphecca' },
  { id: 44816, raHours: 9.1333, decDeg: -43.4326, mag: 2.23, bv: 1.66, name: 'Suhail' },
  { id: 100453, raHours: 20.3705, decDeg: 40.2567, mag: 2.23, bv: 0.67, name: 'Sadr' },
  { id: 3179, raHours: 0.6751, decDeg: 56.5373, mag: 2.24, bv: 1.17, name: 'Schedar' },
  { id: 87833, raHours: 17.9434, decDeg: 51.4889, mag: 2.24, bv: 1.52, name: 'Eltanin' },
  { id: 25930, raHours: 5.5334, decDeg: -0.2991, mag: 2.25, bv: -0.22, name: 'Mintaka' },
  { id: 746, raHours: 0.1529, decDeg: 59.1498, mag: 2.28, bv: 0.34, name: 'Caph' },
  { id: 82396, raHours: 16.8361, decDeg: -34.2932, mag: 2.29, bv: 1.15, name: 'Larawag' },
  { id: 78401, raHours: 16.0056, decDeg: -22.6217, mag: 2.29, bv: -0.12, name: 'Dschubba' },
  { id: 71860, raHours: 14.6989, decDeg: -47.3882, mag: 2.30, bv: -0.20 },
  { id: 53910, raHours: 11.0307, decDeg: 56.3824, mag: 2.34, bv: 0.00, name: 'Merak' },
  { id: 72105, raHours: 14.7498, decDeg: 27.0742, mag: 2.35, bv: 0.97, name: 'Izar' },
  { id: 107315, raHours: 21.7364, decDeg: 9.8750, mag: 2.38, bv: 1.52, name: 'Enif' },
  { id: 86670, raHours: 17.7081, decDeg: -39.0300, mag: 2.39, bv: -0.22 },
  { id: 2081, raHours: 0.4381, decDeg: -42.3060, mag: 2.40, bv: 1.09, name: 'Ankaa' },
  { id: 58001, raHours: 11.8972, decDeg: 53.6948, mag: 2.41, bv: 0.00, name: 'Phecda' },
  { id: 84012, raHours: 17.1729, decDeg: -15.7249, mag: 2.43, bv: 0.06, name: 'Sabik' },
  { id: 113881, raHours: 23.0629, decDeg: 28.0828, mag: 2.44, bv: 1.67, name: 'Scheat' },
  { id: 35904, raHours: 7.4016, decDeg: -29.3031, mag: 2.45, bv: -0.08, name: 'Aludra' },
  { id: 105199, raHours: 21.3096, decDeg: 62.5856, mag: 2.45, bv: 0.22, name: 'Alderamin' },
  { id: 45941, raHours: 9.3685, decDeg: -55.0107, mag: 2.47, bv: -0.18, name: 'Markeb' },
  { id: 102488, raHours: 20.7702, decDeg: 33.9703, mag: 2.48, bv: 1.03, name: 'Gienah Cyg' },
  { id: 113963, raHours: 23.0793, decDeg: 15.2053, mag: 2.49, bv: -0.04, name: 'Markab' },
  { id: 14135, raHours: 3.0380, decDeg: 4.0897, mag: 2.54, bv: 1.64, name: 'Menkar' },
  { id: 54872, raHours: 11.2351, decDeg: 20.5237, mag: 2.56, bv: 0.12, name: 'Zosma' },
  { id: 78820, raHours: 16.0906, decDeg: -19.8055, mag: 2.56, bv: -0.07, name: 'Acrab' },
  { id: 25985, raHours: 5.5455, decDeg: -17.8223, mag: 2.58, bv: 0.21, name: 'Arneb' },
  { id: 59803, raHours: 12.2634, decDeg: -17.5419, mag: 2.58, bv: -0.11, name: 'Gienah' },
  { id: 93506, raHours: 19.0435, decDeg: -29.8801, mag: 2.60, bv: 0.08, name: 'Ascella' },
  { id: 74785, raHours: 15.2834, decDeg: -9.3829, mag: 2.61, bv: -0.11, name: 'Zubeneschamali' },
  { id: 77070, raHours: 15.7378, decDeg: 6.4256, mag: 2.63, bv: 1.17, name: 'Unukalhai' },
  { id: 8903, raHours: 1.9107, decDeg: 20.8080, mag: 2.64, bv: 0.13, name: 'Sheratan' },
  { id: 26634, raHours: 5.6608, decDeg: -34.0741, mag: 2.65, bv: -0.12, name: 'Phact' },
  { id: 28380, raHours: 5.9955, decDeg: 37.2126, mag: 2.65, bv: -0.08, name: 'Mahasim' },
  { id: 61359, raHours: 12.5732, decDeg: -23.3968, mag: 2.65, bv: 0.89, name: 'Kraz' },
  { id: 6686, raHours: 1.4303, decDeg: 60.2353, mag: 2.66, bv: 0.13, name: 'Ruchbah' },
  { id: 67927, raHours: 13.9114, decDeg: 18.3977, mag: 2.68, bv: 0.58, name: 'Muphrid' },
  { id: 8886, raHours: 1.9066, decDeg: 63.6701, mag: 3.35, bv: -0.15, name: 'Segin' },
  { id: 23015, raHours: 4.9498, decDeg: 33.1661, mag: 2.69, bv: 1.53, name: 'Hassaleh' },
  { id: 61585, raHours: 12.6197, decDeg: -69.1356, mag: 2.69, bv: -0.20 },
  { id: 85696, raHours: 17.5127, decDeg: -37.2958, mag: 2.70, bv: -0.22, name: 'Lesath' },
  { id: 89931, raHours: 18.3499, decDeg: -29.8281, mag: 2.72, bv: 1.38, name: 'Kaus Media' },
  { id: 97278, raHours: 19.7710, decDeg: 10.6132, mag: 2.72, bv: 1.52, name: 'Tarazed' },
  { id: 72622, raHours: 14.8480, decDeg: -16.0418, mag: 2.75, bv: 0.15, name: 'Zubenelgenubi' },
  { id: 86742, raHours: 17.7246, decDeg: 4.5673, mag: 2.76, bv: 1.16, name: 'Cebalrai' },
  { id: 23875, raHours: 5.1308, decDeg: -5.0864, mag: 2.78, bv: 0.13, name: 'Cursa' },
  { id: 80816, raHours: 16.5037, decDeg: 21.4896, mag: 2.78, bv: 0.94, name: 'Kornephoros' },
  { id: 84345, raHours: 17.2441, decDeg: 14.3903, mag: 2.78, bv: 1.44, name: 'Rasalgethi' },
  { id: 25606, raHours: 5.4707, decDeg: -20.7594, mag: 2.81, bv: 0.82, name: 'Nihal' },
  { id: 81693, raHours: 16.6881, decDeg: 31.6027, mag: 2.81, bv: 0.65 },
  { id: 81266, raHours: 16.5981, decDeg: -28.2160, mag: 2.82, bv: -0.25 },
  { id: 90496, raHours: 18.4665, decDeg: -25.4217, mag: 2.82, bv: 1.04, name: 'Kaus Borealis' },
  { id: 1067, raHours: 0.2206, decDeg: 15.1836, mag: 2.83, bv: -0.23, name: 'Algenib' },
  { id: 77952, raHours: 15.9191, decDeg: -63.4307, mag: 2.83, bv: 0.29 },
  { id: 18246, raHours: 3.9020, decDeg: 31.8836, mag: 2.84, bv: 0.12 },
  { id: 17702, raHours: 3.7914, decDeg: 24.1051, mag: 2.85, bv: -0.09, name: 'Alcyone' },
  { id: 63608, raHours: 13.0363, decDeg: 10.9591, mag: 2.85, bv: 0.94, name: 'Vindemiatrix' },
  { id: 97165, raHours: 19.7496, decDeg: 45.1308, mag: 2.86, bv: -0.03, name: 'Fawaris' },
  { id: 74946, raHours: 15.3154, decDeg: -68.6797, mag: 2.87, bv: 0.00 },
  { id: 78265, raHours: 15.9809, decDeg: -26.1141, mag: 2.89, bv: -0.19, name: 'Fang' },
  { id: 63125, raHours: 12.9338, decDeg: 38.3184, mag: 2.89, bv: -0.12, name: 'Cor Caroli' },
  { id: 18532, raHours: 3.9642, decDeg: 40.0102, mag: 2.90, bv: -0.18 },
  { id: 106278, raHours: 21.5260, decDeg: -5.5712, mag: 2.90, bv: 0.83, name: 'Sadalsuud' },
  { id: 14328, raHours: 3.0799, decDeg: 53.5064, mag: 2.91, bv: 0.70 },
  { id: 60965, raHours: 12.4976, decDeg: -16.5154, mag: 2.94, bv: -0.05, name: 'Algorab' },
  { id: 109074, raHours: 22.0964, decDeg: -0.3198, mag: 2.95, bv: 0.98, name: 'Sadalmelik' },
  { id: 18543, raHours: 3.9672, decDeg: -13.5085, mag: 2.97, bv: 1.59, name: 'Zaurak' },
  { id: 47908, raHours: 9.7642, decDeg: 23.7743, mag: 2.97, bv: 0.81 },
  { id: 88635, raHours: 18.0968, decDeg: -30.4241, mag: 2.98, bv: 1.00, name: 'Alnasl' },
  { id: 87073, raHours: 17.7931, decDeg: -40.1270, mag: 2.99, bv: 0.51 },
  { id: 10064, raHours: 2.1591, decDeg: 34.9873, mag: 3.00, bv: 0.14 },
  { id: 54539, raHours: 11.1610, decDeg: 44.4985, mag: 3.00, bv: 1.14 },
  { id: 82514, raHours: 16.8644, decDeg: -38.0474, mag: 3.00, bv: -0.20 },
  { id: 30122, raHours: 6.3385, decDeg: -30.0633, mag: 3.02, bv: -0.18, name: 'Furud' },
  { id: 62322, raHours: 12.7715, decDeg: -68.1081, mag: 3.04, bv: -0.18 },
  { id: 71075, raHours: 14.5346, decDeg: 38.3083, mag: 3.04, bv: 0.19, name: 'Seginus' },
  { id: 95947, raHours: 19.5120, decDeg: 27.9597, mag: 3.05, bv: 1.09, name: 'Albireo' },
  { id: 50801, raHours: 10.3720, decDeg: 41.4995, mag: 3.06, bv: 1.58, name: 'Tania Australis' },
  { id: 75097, raHours: 15.3454, decDeg: 71.8340, mag: 3.05, bv: 0.05, name: 'Pherkad' },
  { id: 61932, raHours: 12.6919, decDeg: -48.9599, mag: 2.17, bv: -0.02 },
  { id: 67464, raHours: 13.8253, decDeg: -42.4737, mag: 2.55, bv: -0.22 },
  { id: 73273, raHours: 14.9756, decDeg: -43.1339, mag: 2.68, bv: -0.22 },
  { id: 59774, raHours: 12.2571, decDeg: 57.0326, mag: 3.31, bv: 0.08, name: 'Megrez' },
];

export const CONSTELLATIONS: readonly ConstellationLine[] = [
  {
    id: 'orion',
    name: 'Orion',
    edges: [
      [27989, 25336], // Betelgeuse - Bellatrix
      [25336, 25930], // Bellatrix - Mintaka
      [25930, 26311], // Mintaka - Alnilam
      [26311, 26727], // Alnilam - Alnitak
      [26727, 27989], // Alnitak - Betelgeuse
      [25930, 24436], // Mintaka - Rigel
      [24436, 27366], // Rigel - Saiph
      [27366, 26727], // Saiph - Alnitak
    ],
  },
  {
    id: 'ursa-major',
    name: 'Big Dipper',
    edges: [
      [54061, 53910], // Dubhe - Merak
      [53910, 58001], // Merak - Phecda
      [58001, 59774], // Phecda - Megrez
      [59774, 54061], // Megrez - Dubhe
      [59774, 62956], // Megrez - Alioth
      [62956, 65378], // Alioth - Mizar
      [65378, 67301], // Mizar - Alkaid
    ],
  },
  {
    id: 'cassiopeia',
    name: 'Cassiopeia',
    edges: [
      [746, 3179],    // Caph - Schedar
      [3179, 4427],   // Schedar - Gamma Cas
      [4427, 6686],   // Gamma Cas - Ruchbah
      [6686, 8886],   // Ruchbah - Segin
    ],
  },
  {
    id: 'scorpius',
    name: 'Scorpius',
    edges: [
      [78820, 78401], // Acrab - Dschubba
      [78401, 78265], // Dschubba - Fang (Pi Sco)
      [78401, 80763], // Dschubba - Antares
      [80763, 81266], // Antares - Tau Sco
      [81266, 82396], // Tau Sco - Larawag (Eps Sco)
      [82396, 82514], // Eps Sco - Mu1 Sco
      [82514, 86228], // Mu1 Sco - Sargas
      [86228, 86670], // Sargas - Kappa Sco
      [86670, 85927], // Kappa Sco - Shaula
      [85927, 85696], // Shaula - Lesath
    ],
  },
  {
    id: 'cygnus',
    name: 'Cygnus',
    edges: [
      [102098, 100453], // Deneb - Sadr
      [100453, 95947],  // Sadr - Albireo
      [97165, 100453],  // Fawaris (Delta Cyg) - Sadr
      [100453, 102488], // Sadr - Gienah Cyg
    ],
  },
  {
    id: 'leo',
    name: 'Leo',
    edges: [
      [47908, 50583], // Epsilon Leo - Algieba
      [50583, 49669], // Algieba - Regulus
      [50583, 54872], // Algieba - Zosma
      [54872, 57632], // Zosma - Denebola
      [57632, 49669], // Denebola - Regulus
    ],
  },
  {
    id: 'summer-triangle',
    name: 'Summer Triangle',
    edges: [
      [91262, 102098], // Vega - Deneb
      [102098, 97649], // Deneb - Altair
      [97649, 91262],  // Altair - Vega
    ],
  },
];

// ---------------------------------------------------------------------------
// B-V Spectral Color Mapping
// ---------------------------------------------------------------------------

interface ColorKnot {
  bv: number;
  rgb: readonly [number, number, number];
}

const BV_KNOTS: readonly ColorKnot[] = [
  { bv: -0.30, rgb: [155, 184, 255] }, // O/B: cool ice-blue
  { bv: 0.00, rgb: [212, 228, 255] },  // A0: crisp blue-white
  { bv: 0.30, rgb: [248, 249, 255] },  // F0: pure white
  { bv: 0.65, rgb: [255, 242, 214] },  // G2: warm cream
  { bv: 1.15, rgb: [255, 212, 152] },  // K2: warm gold
  { bv: 1.85, rgb: [255, 166, 102] },  // M2: warm orange-gold
];

function toHexByte(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0');
}

/**
 * Convert a star's B-V color index to a physically grounded RGB hex color:
 * cool ice-blue for O/B stars, crisp white for A/F stars, warm orange-gold
 * for K/M giants.
 */
export function bvToStarColor(bv: number): string {
  if (bv <= BV_KNOTS[0].bv) {
    const [r, g, b] = BV_KNOTS[0].rgb;
    return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
  }
  const last = BV_KNOTS[BV_KNOTS.length - 1];
  if (bv >= last.bv) {
    const [r, g, b] = last.rgb;
    return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
  }

  for (let i = 0; i < BV_KNOTS.length - 1; i++) {
    const k0 = BV_KNOTS[i];
    const k1 = BV_KNOTS[i + 1];
    if (bv >= k0.bv && bv <= k1.bv) {
      const t = (bv - k0.bv) / (k1.bv - k0.bv);
      const r = k0.rgb[0] + (k1.rgb[0] - k0.rgb[0]) * t;
      const g = k0.rgb[1] + (k1.rgb[1] - k0.rgb[1]) * t;
      const b = k0.rgb[2] + (k1.rgb[2] - k0.rgb[2]) * t;
      return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
    }
  }
  return '#f8f9ff';
}

// ---------------------------------------------------------------------------
// Horizontal Projection
// ---------------------------------------------------------------------------

function toDays(date: Date): number {
  return date.valueOf() / 86400000 - 0.5 + 2440588 - 2451545;
}

function gmstDegrees(date: Date): number {
  const d = toDays(date);
  const t = d / 36525;
  const deg =
    280.46061837 +
    360.98564736629 * d +
    0.000387933 * t * t -
    (t * t * t) / 38710000;
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

function normalizeDeg(deg: number): number {
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

/**
 * Rigorous IAU 1976 / Meeus eq. 21.3 equatorial precession from J2000.0
 * to mean equinox of date `date`. Corrects the ~0.36° drift accumulated by 2026.
 */
export function precessJ2000ToDate(
  raRad: number,
  decRad: number,
  date: Date
): { raRad: number; decRad: number } {
  const T = toDays(date) / 36525;
  const T2 = T * T;
  const T3 = T2 * T;
  const arcsecToRad = Math.PI / (180 * 3600);
  const zeta = (2306.2181 * T + 0.30188 * T2 + 0.017998 * T3) * arcsecToRad;
  const z = (2306.2181 * T + 1.09468 * T2 + 0.018203 * T3) * arcsecToRad;
  const theta = (2004.3109 * T - 0.42665 * T2 - 0.041833 * T3) * arcsecToRad;

  const cosDec = Math.cos(decRad);
  const sinDec = Math.sin(decRad);
  const cosRaZ = Math.cos(raRad + zeta);
  const sinRaZ = Math.sin(raRad + zeta);
  const cosTh = Math.cos(theta);
  const sinTh = Math.sin(theta);

  const A = cosDec * sinRaZ;
  const B = cosTh * cosDec * cosRaZ - sinTh * sinDec;
  const C = sinTh * cosDec * cosRaZ + cosTh * sinDec;

  return {
    raRad: Math.atan2(A, B) + z,
    decRad: Math.asin(Math.max(-1, Math.min(1, C))),
  };
}

/**
 * Project the bright star catalog and 7 constellation stick-figures into
 * topocentric horizontal coordinates (azimuth CW from North, altitude in deg)
 * at observer `(lat, lon)` for `date`, including J2000 -> date precession.
 */
export function projectStarCatalog(
  date: Date,
  lat: number,
  lon: number
): { stars: ProjectedStar[]; constellations: ProjectedConstellation[] } {
  const lstRad = (gmstDegrees(date) + lon) * DEG2RAD;
  const phi = lat * DEG2RAD;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);

  const starById = new Map<number, ProjectedStar>();
  const stars: ProjectedStar[] = [];

  for (const star of BRIGHT_STARS) {
    const precessed = precessJ2000ToDate(star.raHours * 15 * DEG2RAD, star.decDeg * DEG2RAD, date);
    const raRad = precessed.raRad;
    const decRad = precessed.decRad;
    const sinDec = Math.sin(decRad);
    const cosDec = Math.cos(decRad);

    let hourAngle = (lstRad - raRad) % TWO_PI;
    if (hourAngle < 0) hourAngle += TWO_PI;

    const cosH = Math.cos(hourAngle);
    const sinH = Math.sin(hourAngle);

    const sinAlt = Math.max(-1, Math.min(1, sinPhi * sinDec + cosPhi * cosDec * cosH));
    const altitude = Math.asin(sinAlt) * RAD2DEG;
    const azimuth = normalizeDeg(
      Math.atan2(
        -cosDec * sinH,
        sinDec * cosPhi - cosDec * sinPhi * cosH
      ) * RAD2DEG
    );

    const projected: ProjectedStar = {
      id: star.id,
      name: star.name,
      raHours: star.raHours,
      decDeg: star.decDeg,
      mag: star.mag,
      bv: star.bv,
      color: bvToStarColor(star.bv),
      azimuth,
      altitude,
    };
    stars.push(projected);
    starById.set(star.id, projected);
  }

  const constellations: ProjectedConstellation[] = [];
  for (const def of CONSTELLATIONS) {
    const segments: Array<{ from: ProjectedStar; to: ProjectedStar }> = [];
    for (const [fromId, toId] of def.edges) {
      const from = starById.get(fromId);
      const to = starById.get(toId);
      if (from && to) {
        segments.push({ from, to });
      }
    }
    constellations.push({
      id: def.id,
      name: def.name,
      segments,
    });
  }

  return { stars, constellations };
}
