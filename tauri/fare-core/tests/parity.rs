//! The Rust core must give exactly the same answers as the JavaScript reference (app/core.js).
//! Regenerate the expected file with `node tools/gen_fixture.mjs` after changing data or JS logic.

use fare_core::{net, Plan, Pref};
use serde::Deserialize;
use std::collections::HashMap;

#[derive(Deserialize)]
struct Fixture {
    prefs: Vec<Pref>,
    /// the other passengers, whose way between systems is checked too
    who: Vec<String>,
    cases: HashMap<String, Option<Case>>,
}

#[derive(Deserialize, Debug, PartialEq)]
struct Case {
    k: String,
    t: Option<Vec<Option<i32>>>,
    v: Option<Vec<String>>,
    r: Option<String>,
    g: Option<f64>,
    p: Vec<Option<(Option<i32>, String, String)>>,
    /// per passenger in `who`: the interchanges of their fare (or its kind), space separated
    w: String,
}

fn normalize(p: &Plan, prefs: &[Pref], who: &[String], a: &str, b: &str) -> Case {
    let f = &p.fare;
    let legs = p.route.as_ref().map(|r| &r.legs);
    Case {
        k: f.kind.clone(),
        t: f.total.as_ref().map(|t| vec![t.adult, t.student, t.senior, t.child, t.single, t.mins, t.stops, t.transfers, Some(t.est as i32)]),
        v: f.via_ids.as_ref().map(|v| v.to_vec()),
        r: legs.map(|ls| {
            ls.iter()
                .map(|l| if l.walk { format!("W:{}>{}", l.from, l.to) } else { format!("{}:{}", l.line.as_deref().unwrap_or(""), l.stops.join(",")) })
                .collect::<Vec<_>>()
                .join("|")
        }),
        // same summation order as the JS: per leg ((q + x) + 2y), then across legs
        g: legs.map(|ls| {
            let s = ls.iter().fold(0.0, |s, l| s + l.pts.iter().fold(0.0, |q, [x, y]| q + x + 2.0 * y));
            (s * 1000.0).round() / 1000.0
        }),
        p: prefs
            .iter()
            .map(|pr| {
                if f.kind == "missing" {
                    return None;
                }
                let q = net().price_for(f, pr);
                let parts = q.parts.iter().map(|x| format!("{}:{}:{}", x.op, x.card, x.price)).collect::<Vec<_>>().join(" ");
                let parts = match &q.cap {
                    Some(c) => format!("{parts} cap:{}:{}:{}:{}:{}", c.save, c.gate, c.net, c.refund, c.used),
                    None => parts,
                };
                let parts = match &q.day {
                    Some(c) => format!("{parts} day:{}:{}:{}:{}:{}", c.save, c.gate, c.net, c.refund, c.used),
                    None => parts,
                };
                Some((q.total, parts, q.missing.join(" ")))
            })
            .collect(),
        w: who
            .iter()
            .map(|w| {
                let r = net().fare(a, b, w);
                r.via_ids.map_or(r.kind, |v| v.join(","))
            })
            .collect::<Vec<_>>()
            .join(" "),
    }
}

#[test]
fn rust_matches_javascript_on_every_station_pair() {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixture.json");
    let fx: Fixture = serde_json::from_str(&std::fs::read_to_string(path).expect("run `node tools/gen_fixture.mjs` first")).unwrap();
    let mut bad = vec![];
    for (key, want) in &fx.cases {
        let (a, b) = key.split_once('>').unwrap();
        let got = net().plan(a, b, &fx.prefs[0]).map(|p| normalize(&p, &fx.prefs, &fx.who, a, b));
        let same = match (&got, want) {
            (Some(g), Some(w)) => {
                let geo = match (g.g, w.g) {
                    (Some(x), Some(y)) => (x - y).abs() < 1e-6,
                    (None, None) => true,
                    _ => false,
                };
                geo && g.k == w.k && g.t == w.t && g.v == w.v && g.r == w.r && g.p == w.p && g.w == w.w
            }
            (None, None) => true,
            _ => false,
        };
        if !same {
            bad.push(format!("{key}\n  rust: {got:?}\n  js:   {want:?}"));
        }
    }
    assert!(fx.cases.len() > 29_000, "fixture looks incomplete: {}", fx.cases.len());
    assert!(bad.is_empty(), "{} of {} pairs differ, first ones:\n{}", bad.len(), fx.cases.len(), bad.iter().take(5).cloned().collect::<Vec<_>>().join("\n"));
}
