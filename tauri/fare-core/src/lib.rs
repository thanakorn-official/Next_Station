//! BTS + MRT fare lookup, route finding and card pricing.
//!
//! Rust port of `app/core.js` + `app/route.js`. `tests/parity.rs` checks that this crate gives the
//! same answer as the JavaScript reference on every ordered station pair, and
//! `tests/data_consistency.rs` checks the route graph against the stop counts scraped from BTS / BEM.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::OnceLock;

/// Map size in drawing units (the map image is laid out as 1932 x 1932).
pub const W: f64 = 1932.0;
/// Cost of walking between two separate stations, relative to riding one stop (=1).
const WALKCOST: u64 = 4;
const INF: u64 = u64::MAX;

// ---------------------------------------------------------------- data

#[derive(Debug, Clone, Deserialize)]
pub struct Station {
    pub id: String,
    pub th: String,
    #[serde(default)]
    pub en: String,
    pub lines: Vec<String>,
    pub op: String,
}

/// `app_data.json`, written by `tools/prepare.mjs` from `app/data.js` + `app/coords.js`.
#[derive(Debug, Deserialize)]
pub struct Data {
    pub stations: Vec<Station>,
    /// "A|B" -> [single, student, adult, senior, mins, stops, transfers]
    pub bts: HashMap<String, Vec<Option<i32>>>,
    /// "A|B" -> [card adult, student, senior, child, token adult, student, senior, child, mins, stops]
    pub mrt: HashMap<String, Vec<Option<i32>>>,
    /// [BTS station, MRT station, label]
    pub interchanges: Vec<(String, String, String)>,
    /// station -> position as a fraction of the map size
    pub coords: HashMap<String, (f64, f64)>,
}

// ---------------------------------------------------------------- output types (same JSON shape as core.js)

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct Who {
    pub adult: Option<i32>,
    pub student: Option<i32>,
    pub senior: Option<i32>,
    pub child: Option<i32>,
}

impl Who {
    fn get(&self, who: &str) -> Option<i32> {
        match who {
            "adult" => self.adult,
            "student" => self.student,
            "senior" => self.senior,
            "child" => self.child,
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct Fare {
    pub adult: Option<i32>,
    pub student: Option<i32>,
    pub senior: Option<i32>,
    pub child: Option<i32>,
    pub single: Option<i32>,
    #[serde(rename = "tokenBy", skip_serializing_if = "Option::is_none")]
    pub token_by: Option<Who>,
    pub mins: Option<i32>,
    pub stops: Option<i32>,
    pub transfers: Option<i32>,
}

impl Fare {
    pub fn get(&self, who: &str) -> Option<i32> {
        match who {
            "adult" => self.adult,
            "student" => self.student,
            "senior" => self.senior,
            "child" => self.child,
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct FareLeg {
    pub op: String,
    pub from: String,
    pub to: String,
    pub f: Fare,
}

#[derive(Debug, Clone, Serialize)]
pub struct FareResult {
    /// "direct", "cross" (BTS <-> MRT, summed at an interchange) or "missing"
    pub kind: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub total: Option<Fare>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub legs: Vec<FareLeg>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub via: Option<String>,
    #[serde(rename = "viaIds", skip_serializing_if = "Option::is_none")]
    pub via_ids: Option<[String; 2]>,
}

impl FareResult {
    fn missing() -> Self {
        FareResult { kind: "missing".into(), total: None, legs: vec![], via: None, via_ids: None }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct Leg {
    pub walk: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub line: Option<String>,
    pub from: String,
    pub to: String,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub stops: Vec<String>,
    /// polyline in map units (incl. bend points)
    pub pts: Vec<[f64; 2]>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Route {
    pub legs: Vec<Leg>,
    /// only for a plain graph path (not for a BTS<->MRT composed route)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rides: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub transfers: Option<usize>,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
pub struct Cards {
    #[serde(default)]
    pub bts_stored: bool,
    #[serde(default)]
    pub bts_single: bool,
    #[serde(default)]
    pub mrt_card: bool,
    #[serde(default)]
    pub mrt_token: bool,
}

/// What the user ticked in "บัตรของฉัน".
#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct Pref {
    /// "adult" | "student" | "senior" | "child"
    pub who: String,
    pub cards: Cards,
}

#[derive(Debug, Clone, Serialize)]
pub struct Part {
    pub op: String,
    pub from: String,
    pub to: String,
    pub card: String,
    pub price: i32,
}

#[derive(Debug, Clone, Serialize)]
pub struct Price {
    pub parts: Vec<Part>,
    pub missing: Vec<String>,
    pub total: Option<i32>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Plan {
    pub fare: FareResult,
    pub route: Option<Route>,
    pub price: Option<Price>,
}

// ---------------------------------------------------------------- network (graph)

fn rng(p: &str, a: u32, b: u32, pad: bool) -> Vec<String> {
    (a..=b).map(|i| if pad { format!("{p}{i:02}") } else { format!("{p}{i}") }).collect()
}

fn strs(v: &[&str]) -> Vec<String> {
    v.iter().map(|s| s.to_string()).collect()
}

/// Ordered stations of each line, as (line id, stations). N6 (Sena Ruam) is not open.
fn sequences() -> Vec<(&'static str, Vec<String>)> {
    let mut sukhumvit: Vec<String> = rng("N", 7, 24, false).into_iter().rev().collect();
    sukhumvit.extend(strs(&["N5", "N4", "N3", "N2", "N1", "CEN"]));
    sukhumvit.extend(rng("E", 1, 23, false));
    let mut silom = strs(&["W1", "CEN"]);
    silom.extend(rng("S", 1, 12, false));
    let mut blue_west = strs(&["BL01"]);
    blue_west.extend(rng("BL", 33, 38, true));
    vec![
        ("1", sukhumvit),
        ("2", silom),
        ("3", strs(&["G1", "G2", "G3"])),
        ("4", rng("YL", 1, 23, true)),
        ("5", rng("PK", 1, 30, true)),
        ("5", strs(&["PK10", "MT01", "MT02"])),
        ("PP", rng("PP", 1, 16, true)),
        ("BL", blue_west),
        ("BL", rng("BL", 1, 32, true)), // loop; BL32 joins BL01 again below
    ]
}

/// Walking interchanges between separate stations.
const WALK: [(&str, &str); 11] = [
    ("N17", "PK16"), ("E15", "YL23"), ("S7", "G1"), ("BL10", "PP16"), ("N8", "BL13"), ("N9", "BL14"),
    ("E4", "BL22"), ("S2", "BL26"), ("S12", "BL34"), ("YL01", "BL15"), ("PK01", "PP11"),
];

/// Bend points so the drawn line follows the map's curves.
const BEND: [(&str, f64, f64); 18] = [
    ("N23|N22", 1160.0, 97.0), ("E10|E11", 1432.0, 1290.0), ("S6|S7", 905.0, 1420.0), ("BL06|BL07", 520.0, 930.0), ("BL09|BL10", 649.0, 800.0),
    ("BL12|BL13", 933.0, 800.0), ("BL13|BL14", 933.0, 697.0), ("BL15|BL16", 1062.0, 697.0), ("BL18|BL19", 1194.0, 819.0),
    ("BL23|BL24", 1194.0, 1217.0), ("BL30|BL31", 668.0, 1217.0), ("BL31|BL32", 606.0, 1284.0), ("PK24|PK25", 1565.0, 309.0),
    ("PK10|MT01", 597.0, 285.0), ("PK06|PK07", 420.0, 309.0), ("YL20|YL21", 1597.0, 1497.0), ("YL09|YL10", 1597.0, 860.0),
    ("YL05|YL06", 1395.0, 680.0),
];

struct Edge {
    to: usize,
    line: Option<String>, // None = walking interchange
    cost: u64,
}

pub struct Net {
    pub data: Data,
    idx: HashMap<String, usize>,
    adj: Vec<Vec<Edge>>,
    bend: HashMap<&'static str, Vec<[f64; 2]>>,
}

fn js_lt(a: Option<i32>, b: Option<i32>) -> bool {
    // JavaScript `<` on number|null (null counts as 0)
    a.unwrap_or(0) < b.unwrap_or(0)
}

fn add(a: Option<i32>, b: Option<i32>) -> Option<i32> {
    Some(a? + b?)
}

impl Net {
    pub fn from_json(json: &str) -> Result<Net, serde_json::Error> {
        let data: Data = serde_json::from_str(json)?;
        let idx: HashMap<String, usize> = data.stations.iter().enumerate().map(|(i, s)| (s.id.clone(), i)).collect();
        let mut adj: Vec<Vec<Edge>> = (0..data.stations.len()).map(|_| Vec::new()).collect();
        let mut link = |a: &str, b: &str, line: Option<&str>, cost: u64| {
            if let (Some(&i), Some(&j)) = (idx.get(a), idx.get(b)) {
                adj[i].push(Edge { to: j, line: line.map(String::from), cost });
                adj[j].push(Edge { to: i, line: line.map(String::from), cost });
            }
        };
        for (line, seq) in sequences() {
            for w in seq.windows(2) {
                link(&w[0], &w[1], Some(line), 1);
            }
        }
        link("BL32", "BL01", Some("BL"), 1);
        for (a, b) in WALK {
            link(a, b, None, WALKCOST);
        }
        let mut bend: HashMap<&'static str, Vec<[f64; 2]>> = HashMap::new();
        for (k, x, y) in BEND {
            bend.entry(k).or_default().push([x, y]);
        }
        Ok(Net { data, idx, adj, bend })
    }

    pub fn station(&self, id: &str) -> Option<&Station> {
        self.idx.get(id).map(|&i| &self.data.stations[i])
    }

    fn p(&self, id: &str) -> [f64; 2] {
        let c = self.data.coords[id];
        [c.0 * W, c.1 * W]
    }

    /// bend points then the end station, for drawing x -> y
    fn seg(&self, x: &str, y: &str) -> Vec<[f64; 2]> {
        let k1 = format!("{x}|{y}");
        let k2 = format!("{y}|{x}");
        let mut out: Vec<[f64; 2]> = if let Some(m) = self.bend.get(k1.as_str()) {
            m.clone()
        } else if let Some(m) = self.bend.get(k2.as_str()) {
            m.iter().rev().cloned().collect()
        } else {
            vec![]
        };
        out.push(self.p(y));
        out
    }

    // ------------------------------------------------------------ fares

    fn row<'a>(map: &'a HashMap<String, Vec<Option<i32>>>, a: &str, b: &str) -> Option<&'a Vec<Option<i32>>> {
        map.get(&format!("{a}|{b}")).or_else(|| map.get(&format!("{b}|{a}")))
    }

    pub fn bts_fare(&self, a: &str, b: &str) -> Option<Fare> {
        if a == b {
            return Some(Fare { adult: Some(0), student: Some(0), senior: Some(0), child: None, single: Some(0), mins: Some(0), stops: Some(0), ..Default::default() });
        }
        let r = Self::row(&self.data.bts, a, b)?;
        let g = |i: usize| r.get(i).copied().flatten();
        Some(Fare { single: g(0), student: g(1), adult: g(2), senior: g(3), child: None, mins: g(4), stops: g(5), transfers: g(6), token_by: None })
    }

    pub fn mrt_fare(&self, a: &str, b: &str) -> Option<Fare> {
        if a == b {
            return Some(Fare { adult: Some(0), student: Some(0), senior: Some(0), child: Some(0), single: Some(0), mins: Some(0), stops: Some(0), ..Default::default() });
        }
        let r = Self::row(&self.data.mrt, a, b)?;
        let g = |i: usize| r.get(i).copied().flatten();
        Some(Fare {
            adult: g(0), student: g(1), senior: g(2), child: g(3), single: g(4),
            token_by: Some(Who { adult: g(4), student: g(5), senior: g(6), child: g(7) }),
            mins: g(8), stops: g(9), transfers: None,
        })
    }

    fn sum(f1: &Fare, f2: &Fare) -> Fare {
        Fare {
            adult: add(f1.adult, f2.adult), student: add(f1.student, f2.student), senior: add(f1.senior, f2.senior),
            child: add(f1.child, f2.child), single: add(f1.single, f2.single), mins: add(f1.mins, f2.mins),
            ..Default::default()
        }
    }

    /// Fare between two stations: direct within one operator, or BTS + MRT summed at the cheapest interchange.
    pub fn fare(&self, a: &str, b: &str) -> FareResult {
        let (Some(sa), Some(sb)) = (self.station(a), self.station(b)) else { return FareResult::missing() };
        if sa.op == sb.op {
            let f = if sa.op == "BTS" { self.bts_fare(a, b) } else { self.mrt_fare(a, b) };
            return match f {
                Some(f) => FareResult { kind: "direct".into(), total: Some(f.clone()), legs: vec![FareLeg { op: sa.op.clone(), from: a.into(), to: b.into(), f }], via: None, via_ids: None },
                None => FareResult::missing(),
            };
        }
        let a_is_bts = sa.op == "BTS";
        let (bs, ms) = if a_is_bts { (a, b) } else { (b, a) };
        let mut best: Option<FareResult> = None;
        for (bt, mr, label) in &self.data.interchanges {
            let (Some(f1), Some(f2)) = (self.bts_fare(bs, bt), self.mrt_fare(mr, ms)) else { continue };
            let t = Self::sum(&f1, &f2);
            let legs = if a_is_bts {
                vec![FareLeg { op: "BTS".into(), from: a.into(), to: bt.clone(), f: f1 }, FareLeg { op: "MRT".into(), from: mr.clone(), to: b.into(), f: f2 }]
            } else {
                vec![FareLeg { op: "MRT".into(), from: a.into(), to: mr.clone(), f: f2 }, FareLeg { op: "BTS".into(), from: bt.clone(), to: b.into(), f: f1 }]
            };
            let better = match &best {
                None => true,
                Some(cur) => js_lt(t.adult, cur.total.as_ref().and_then(|x| x.adult)),
            };
            if better {
                best = Some(FareResult { kind: "cross".into(), total: Some(t), legs, via: Some(label.clone()), via_ids: Some([bt.clone(), mr.clone()]) });
            }
        }
        best.unwrap_or_else(FareResult::missing)
    }

    // ------------------------------------------------------------ routes

    /// Cheapest path on the station graph (ride a stop = 1, walking interchange = WALKCOST).
    pub fn path(&self, a: &str, b: &str) -> Option<Route> {
        let (&ia, &ib) = (self.idx.get(a)?, self.idx.get(b)?);
        if ia == ib {
            return None;
        }
        let n = self.data.stations.len();
        let mut dist = vec![INF; n];
        let mut done = vec![false; n];
        let mut prev: Vec<Option<(usize, Option<String>)>> = vec![None; n];
        dist[ia] = 0;
        loop {
            // first not-done node with the smallest distance (same tie-break as the JS version)
            let mut u = None;
            let mut best = INF;
            for i in 0..n {
                if !done[i] && dist[i] < best {
                    best = dist[i];
                    u = Some(i);
                }
            }
            let Some(u) = u else { break };
            if u == ib {
                break;
            }
            done[u] = true;
            for e in &self.adj[u] {
                let nd = dist[u] + e.cost;
                if nd < dist[e.to] {
                    dist[e.to] = nd;
                    prev[e.to] = Some((u, e.line.clone()));
                }
            }
        }
        prev[ib].as_ref()?;
        // walk back
        let mut nodes = vec![ib];
        let mut edges: Vec<Option<String>> = vec![];
        let mut c = ib;
        while c != ia {
            let (from, line) = prev[c].clone().expect("path");
            edges.insert(0, line);
            nodes.insert(0, from);
            c = from;
        }
        let id = |i: usize| self.data.stations[i].id.clone();
        let mut legs: Vec<Leg> = vec![];
        let mut cur: Option<usize> = None; // index of the open ride leg
        for (i, line) in edges.iter().enumerate() {
            let (x, y) = (id(nodes[i]), id(nodes[i + 1]));
            match line {
                None => {
                    cur = None;
                    legs.push(Leg { walk: true, line: None, pts: vec![self.p(&x), self.p(&y)], from: x, to: y, stops: vec![] });
                }
                Some(l) => {
                    let open = cur.filter(|&k| legs[k].line.as_deref() == Some(l.as_str()));
                    let k = match open {
                        Some(k) => k,
                        None => {
                            legs.push(Leg { walk: false, line: Some(l.clone()), from: x.clone(), to: x.clone(), stops: vec![x.clone()], pts: vec![self.p(&x)] });
                            legs.len() - 1
                        }
                    };
                    cur = Some(k);
                    let seg = self.seg(&x, &y);
                    let leg = &mut legs[k];
                    leg.stops.push(y.clone());
                    leg.to = y;
                    leg.pts.extend(seg);
                }
            }
        }
        let walks = legs.iter().filter(|l| l.walk).count();
        let transfers = legs.iter().enumerate().filter(|(i, l)| l.walk || (*i > 0 && !legs[i - 1].walk)).count();
        Some(Route { rides: Some(nodes.len() - 1 - walks), transfers: Some(transfers), legs })
    }

    /// Drawn route; a BTS<->MRT trip goes through the same interchange the fare was priced on.
    pub fn compose_route(&self, a: &str, b: &str, r: &FareResult) -> Option<Route> {
        let (sa, sb) = (self.station(a)?, self.station(b)?);
        if sa.op == sb.op {
            return self.path(a, b);
        }
        let (Some(via), true) = (&r.via_ids, r.kind == "cross") else { return self.path(a, b) };
        let (bt, mr) = (via[0].as_str(), via[1].as_str());
        let (x, y) = if sa.op == "BTS" { (bt, mr) } else { (mr, bt) };
        let p1 = if a == x { Some(vec![]) } else { self.path(a, x).map(|r| r.legs) };
        let p2 = if y == b { Some(vec![]) } else { self.path(y, b).map(|r| r.legs) };
        let (Some(p1), Some(p2)) = (p1, p2) else { return self.path(a, b) };
        let mut legs = p1;
        legs.push(Leg { walk: true, line: None, from: x.into(), to: y.into(), stops: vec![], pts: vec![self.p(x), self.p(y)] });
        legs.extend(p2);
        Some(Route { legs, rides: None, transfers: None })
    }

    // ------------------------------------------------------------ price for the user's cards

    fn options(op: &str, f: &Fare, pref: &Pref) -> Vec<(&'static str, i32)> {
        let (w, c) = (pref.who.as_str(), &pref.cards);
        let mut o = vec![];
        if op == "BTS" {
            if let (true, Some(v)) = (c.bts_stored, f.get(w)) { o.push(("bts_stored", v)); }
            if let (true, Some(v)) = (c.bts_single, f.single) { o.push(("bts_single", v)); }
        } else {
            if let (true, Some(v)) = (c.mrt_card, f.get(w)) { o.push(("mrt_card", v)); }
            if let (true, Some(v)) = (c.mrt_token, f.token_by.as_ref().and_then(|t| t.get(w))) { o.push(("mrt_token", v)); }
        }
        o
    }

    /// Each operator leg uses the cheapest ticket the user holds.
    pub fn price_for(&self, r: &FareResult, pref: &Pref) -> Price {
        let (mut parts, mut missing) = (vec![], vec![]);
        for l in r.legs.iter().filter(|l| l.from != l.to) {
            let o = Self::options(&l.op, &l.f, pref);
            let Some(&first) = o.first() else { missing.push(l.op.clone()); continue };
            let best = o.iter().skip(1).fold(first, |x, &y| if y.1 < x.1 { y } else { x });
            parts.push(Part { op: l.op.clone(), from: l.from.clone(), to: l.to.clone(), card: best.0.into(), price: best.1 });
        }
        let total = if missing.is_empty() { Some(parts.iter().map(|p| p.price).sum()) } else { None };
        Price { parts, missing, total }
    }

    pub fn plan(&self, a: &str, b: &str, pref: &Pref) -> Option<Plan> {
        if self.station(a).is_none() || self.station(b).is_none() || a == b {
            return None;
        }
        let fare = self.fare(a, b);
        let route = self.compose_route(a, b, &fare);
        let price = if fare.kind == "missing" { None } else { Some(self.price_for(&fare, pref)) };
        Some(Plan { fare, route, price })
    }
}

/// The network built from the data bundled at compile time.
pub fn net() -> &'static Net {
    static NET: OnceLock<Net> = OnceLock::new();
    NET.get_or_init(|| Net::from_json(include_str!("../data/app_data.json")).expect("bundled app_data.json is valid"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pref(who: &str) -> Pref {
        Pref { who: who.into(), cards: Cards { bts_stored: true, bts_single: false, mrt_card: true, mrt_token: false } }
    }

    #[test]
    fn mrt_tao_poon_to_si_lom_matches_bem() {
        // values shown by metro.bemplc.co.th for BL10 -> BL26
        let r = net().fare("BL10", "BL26");
        let t = r.total.unwrap();
        assert_eq!((t.adult, t.student, t.senior, t.child), (Some(44), Some(40), Some(22), Some(22)));
    }

    #[test]
    fn student_price_uses_student_column() {
        let p = net().plan("N8", "BL26", &pref("student")).unwrap();
        assert_eq!(p.price.unwrap().total, Some(40));
    }

    #[test]
    fn same_station_has_no_plan() {
        assert!(net().plan("N8", "N8", &pref("adult")).is_none());
    }
}
