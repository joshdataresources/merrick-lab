// Recreates the global THREE namespace the prototype expects (r128 CDN build plus examples).
import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';

const THREE = { ...T, OrbitControls, LineSegmentsGeometry, LineMaterial, LineSegments2 };
window.THREE = THREE;
export default THREE;
