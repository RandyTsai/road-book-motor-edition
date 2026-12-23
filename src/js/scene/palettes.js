/**
 * Colour schemes. Each has:
 *  sw     – swatch colours for the picker
 *  plate  – metal base plate, edge – side skirt, water
 *  bands  – 8 realistic-mode colours (0–200, 200–400, … m)
 *  tint   – layered-mode slab colour from lowest to highest
 * The page CSS has a matching :root[data-pal=…] block (src/styles/base.css).
 */
export const PALETTES = {
  sun: {
    name: '晨光',
    sw: ['#f3e3c3', '#a9c98f', '#e9b35b'],
    plate: 0xe3cfa8,
    edge: 0xc9ae7f,
    water: '#9fd3df',
    bands: ['#e3e9c6', '#d2e0b0', '#bcd29d', '#a6c48c', '#cdc391', '#e0cfa2', '#efe3c8', '#fbf6ea'],
    tint: ['#e7d6b3', '#fffaf0'],
  },
  sea: {
    name: '海岸',
    sw: ['#dcebf1', '#8fc8b6', '#5aa9cf'],
    plate: 0xc8d6df,
    edge: 0xa7b8c4,
    water: '#7dc3de',
    bands: ['#d9eee1', '#c4e3d0', '#abd5bf', '#93c7ad', '#b8d1b0', '#d4ddc2', '#eaf0e2', '#ffffff'],
    tint: ['#c9dbe7', '#ffffff'],
  },
  rose: {
    name: '夕霞',
    sw: ['#f6dccd', '#e3b38e', '#d9826b'],
    plate: 0xe8c3ad,
    edge: 0xcf9f86,
    water: '#94c9d8',
    bands: ['#f2e4cf', '#ecd4b9', '#e4c2a2', '#d9ae8c', '#ddb99e', '#e9cfba', '#f4e4d8', '#fff8f1'],
    tint: ['#ebcdbb', '#fff8f2'],
  },
};
