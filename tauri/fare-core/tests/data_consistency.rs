//! The route graph must agree with the stop counts in the fare data: what BEM (MRT) and BTS returned when the
//! fares were scraped, and the station order of the SRT, ARL and BRT tables.

use fare_core::{net, network};

#[test]
fn mrt_stop_counts_match_bem_for_every_pair() {
    let n = net();
    let mut bad = vec![];
    for (key, row) in &n.data.mrt {
        let (a, b) = key.split_once('|').unwrap();
        let rides = n.path(a, b, network("MRT")).and_then(|r| r.rides);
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
        let Some(r) = n.path(a, b, network("BTS")) else {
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

#[test]
fn srt_arl_brt_stop_counts_match_their_lines() {
    let n = net();
    let mut checked = 0;
    for (op, table, pairs) in [("SRT", &n.data.srt, 78), ("ARL", &n.data.arl, 28), ("BRT", &n.data.brt, 91)] {
        assert_eq!(table.len(), pairs, "{op}: every pair of stations has a fare");
        for (key, row) in table {
            let (a, b) = key.split_once('|').unwrap();
            let r = n.path(a, b, network(op)).unwrap_or_else(|| panic!("{op} {key}: no path"));
            assert!(r.legs.iter().all(|l| !l.walk), "{op} {key}: walks");
            assert_eq!(r.rides, row[5].map(|v| v as usize), "{op} {key}: stops");
            checked += 1;
        }
    }
    assert_eq!(checked, 78 + 28 + 91);
}
