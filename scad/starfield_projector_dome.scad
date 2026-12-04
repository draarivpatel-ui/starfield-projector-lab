// Parametric Starfield Pinhole-Aperture Night-Projector Dome Lab
// LED tea-light use only. Never use a candle or open flame.
// Units: millimetres. J2000 RA hours / Dec degrees embedded below.

render_part = "dome"; // "dome", "collar", or "assembly"
observer_latitude = 40;      // degrees, north positive
local_sidereal_time = 5.5;   // decimal hours
sphere_radius = 90;
minimum_altitude = 20;       // spherical-cap horizon in degrees
wall_thickness = 2.4;        // enforced structural minimum: 2.0 mm
min_bridge_web = 1.4;        // enforced by the verified Node exporter
collar_clearance = 0.35;     // FDM radial clearance
bed_limit = 180;
fn = 128;

star_ra=[5.9195,5.2423,5.4188,5.5334,5.6036,5.6793,5.7959,11.0621,11.0307,11.8972,12.2571,12.9004,13.3988,13.7923,0.153,0.675,0.945,1.43,1.907,20.6905,20.3705,20.7706,19.7495,19.512,18.6156,18.8347,18.9824,19.8464,19.7709,19.9219,4.5987,5.4382,3.7914,7.5766,7.7553,6.6285,7.655,6.7525,6.3783,7.1399,6.9771,7.4016,10.1395,10.3328,11.8177,16.4901,17.5601,17.6219,14.261,13.4199,2.5303,14.8451,15.3455,5.2782,5.9921,0.1398,1.1622,2.065,23.0793,23.0629,0.2206,21.7364];
star_dec=[7.407,-8.2016,6.3497,-0.2991,-1.2019,-1.9426,-9.6696,61.751,56.3824,53.6948,57.0326,55.9598,54.9254,49.3133,59.15,56.537,60.717,60.235,63.67,45.2803,40.2567,33.9703,45.1308,27.9597,38.7837,33.3627,32.6896,8.8683,10.6133,6.4068,16.5093,28.6075,24.1051,31.8883,28.0262,16.3993,5.225,-16.7161,-17.9559,-26.3932,-28.9721,-29.3031,11.9672,19.8415,14.5721,-26.432,-37.1038,-42.9978,19.1824,-11.1613,89.2641,74.1555,71.834,45.998,44.9474,29.0904,35.6206,42.3297,15.2053,28.0828,15.1836,9.875];
star_mag=[0.42,0.18,1.64,2.25,1.69,1.74,2.07,1.81,2.34,2.41,3.32,1.76,2.23,1.85,2.28,2.24,2.47,2.68,3.35,1.25,2.23,2.48,2.87,3.18,0.03,3.52,3.25,0.76,2.72,3.71,0.87,1.65,2.85,1.58,1.16,1.93,0.4,-1.44,1.98,1.83,1.5,2.45,1.36,2.08,2.14,1.06,1.62,1.86,-0.05,0.98,1.98,2.07,3,0.08,1.9,2.07,2.07,2.1,2.49,2.44,2.83,2.38];

function wrap_hours(h) = h - 24 * floor(h / 24);
function hour_angle(ra) = wrap_hours(local_sidereal_time - ra) * 15;
function star_alt(ra, dec) = asin(sin(dec) * sin(observer_latitude) + cos(dec) * cos(observer_latitude) * cos(hour_angle(ra)));
function star_az(ra, dec) = atan2(-cos(dec) * sin(hour_angle(ra)), sin(dec) * cos(observer_latitude) - cos(dec) * sin(observer_latitude) * cos(hour_angle(ra)));
function aperture_diameter(mag) = max(1.2, min(3.4, 3.4 + ((mag + 1.5) / 5.3) * (1.2 - 3.4)));
function star_xy(ra, dec) = let(a = star_alt(ra, dec), z = star_az(ra, dec)) [sphere_radius * cos(a) * sin(z), sphere_radius * cos(a) * cos(z)];

rim_z = sphere_radius * sin(minimum_altitude);
cap_radius = sphere_radius * cos(minimum_altitude);

module dome_blank() {
  difference() {
    difference() {
      sphere(r = sphere_radius, $fn = fn);
      sphere(r = sphere_radius - wall_thickness, $fn = fn);
    }
    translate([-sphere_radius, -sphere_radius, -sphere_radius])
      cube([sphere_radius * 2, sphere_radius * 2, rim_z + sphere_radius]);
  }
}

module aperture_cutters() {
  for (i = [0:len(star_ra)-1]) {
    if (star_alt(star_ra[i], star_dec[i]) >= minimum_altitude) {
      p = star_xy(star_ra[i], star_dec[i]);
      translate([p[0], p[1], rim_z - 2])
        cylinder(h = sphere_radius + 8, d = aperture_diameter(star_mag[i]), $fn = 32);
    }
  }
}

module starfield_dome() {
  difference() {
    dome_blank();
    aperture_cutters();
  }
}

module baffle_collar() {
  tea_light_radius = 19;
  inner_radius = tea_light_radius + collar_clearance;
  outer_radius = inner_radius + 8.65;
  height = 12;
  rotate_extrude(angle = 336, $fn = 96) polygon([
    [inner_radius, 0], [outer_radius, 0], [outer_radius, height],
    [inner_radius + 1.55, height], [inner_radius + 1.55, height - 1.3],
    [inner_radius + 0.42, height - 2.15], [inner_radius + 0.42, height - 4.1],
    [inner_radius, height - 4.75]
  ]);
}

echo(str("SAFETY: LED tea-light only; zero open flame."));
echo(str("Nominal cap diameter mm: ", cap_radius * 2, "; bed limit mm: ", bed_limit));
assert(wall_thickness >= 2.0, "wall_thickness must be at least 2.0 mm");
assert(collar_clearance >= 0.35, "collar FDM clearance must be at least 0.35 mm");
assert(cap_radius * 2 <= bed_limit, "dome exceeds 180 mm print-bed fit");

if (render_part == "dome") starfield_dome();
else if (render_part == "collar") baffle_collar();
else if (render_part == "assembly") {
  color("#294a78") starfield_dome();
  color("#f2c56b") baffle_collar();
} else echo("Unknown render_part");
