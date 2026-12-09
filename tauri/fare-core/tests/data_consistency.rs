//! The route graph must agree with the stop counts that BEM (MRT) and BTS returned when the fares were scraped.

use fare_core::net;

#[test]
fn mrt_stop_counts_match_bem_for_every_pair() {
    let n = net();
    let mut bad = vec![];
    for (key, row) in &n.data.mrt {
        let (a, b) = key.split_once('|').unwrap();
        let rides = n.path(a, b).and_then(|r| r.rides);
        let want = row[9].map(|v| v as usize);
        if rides != want {
            bad.push(format!("{key}: graph {rides:?}, BEM {want:?}"));
        }
    }
    assert!(n.data.mrt.len() >= 1431);
    assert!(bad.is_empty(), "{} mismatches: {:?}", bad.len(), &bad[..bad.len().min(5)]);
}

#[test]
fn bts_stop_counts_match_for_trips_without_walking_transfers() {
    let n = net();
    let (mut checked, mut bad) = (0, vec![]);
    for (key, row) in &n.data.bts {
        let (a, b) = key.split_once('|').unwrap();
        let Some(r) = n.path(a, b) else {
            bad.push(format!("{key}: no path"));
            continue;
        };
        if r.legs.iter().any(|l| l.walk) {
            continue; // BTS counts stops differently when its route walks between stations
        }
        // BTS still counts the unopened N6 (Sena Ruam) between N7 and N5
        let n6 = r.legs.iter().any(|l| l.stops.windows(2).any(|w| (w[0] == "N7" && w[1] == "N5") || (w[0] == "N5" && w[1] == "N7")));
        let got = r.rides.unwrap() + usize::from(n6);
        checked += 1;
        if Some(got) != row[5].map(|v| v as usize) {
            bad.push(format!("{key}: graph {got}, BTS {:?}", row[5]));
        }
    }
    assert!(checked > 1500, "too few pairs checked: {checked}");
    assert!(bad.is_empty(), "{} mismatches: {:?}", bad.len(), &bad[..bad.len().min(5)]);
}
