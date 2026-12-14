//! Fare lookup (BTS, MRT, SRT Red, Airport Rail Link, BRT), route finding and card pricing.
//!
//! Rust port of `app/core.js` + `app/route.js`. `tests/parity.rs` checks that this crate gives the
//! same answer as the JavaScript reference on every ordered station pair, and
//! `tests/data_consistency.rs` checks the route graph against the stop counts in the fare data.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};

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
    /// "A|B" -> [single, student, adult, senior, mins, stops, transfers, computed by the app (1, optional)]
    pub bts: HashMap<String, Vec<Option<i32>>>,
    /// "A|B" -> [card adult, student, senior, child, token adult, student, senior, child, mins, stops]
    pub mrt: HashMap<String, Vec<Option<i32>>>,
    /// SRT Red, Airport Rail Link, BRT: "A|B" -> [adult, student, senior, child, single, stops]
    #[serde(default)]
    pub srt: HashMap<String, Vec<Option<i32>>>,
    #[serde(default)]
    pub arl: HashMap<String, Vec<Option<i32>>>,
    #[serde(default)]
    pub brt: HashMap<String, Vec<Option<i32>>>,
    /// walking interchanges between two systems: [station, station, label]
    pub interchanges: Vec<(String, String, String)>,
    /// station -> position as a fraction of the map size
    pub coords: HashMap<String, (f64, f64)>,
    /// "A|B" -> points of the map's track between neighbouring stations A and B, A to B (map units; tools/track.py)
    #[serde(default)]
    pub track: HashMap<String, Vec<[f64; 2]>>,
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
    /// the app summed the lines' fares because the BTS site's fare was missing or too low (build_data.py fix_bts)
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub est: bool,
}

impl Fare {
    /// price for a passenger: "adult", "student", "senior", "child" or "single" (a single journey)
    pub fn get(&self, who: &str) -> Option<i32> {
        match who {
            "adult" => self.adult,
            "student" => self.student,
            "senior" => self.senior,
            "child" => self.child,
            "single" => self.single,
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
    /// "direct", "cross" (two or three systems, each fare summed, changing at interchanges) or "missing"
    pub kind: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub total: Option<Fare>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub legs: Vec<FareLeg>,
    /// labels of the interchanges used, in travel order
    #[serde(skip_serializing_if = "Option::is_none")]
    pub via: Option<Vec<String>>,
    /// the stations of each interchange used, in travel order (leave, arrive, leave, arrive)
    #[serde(rename = "viaIds", skip_serializing_if = "Option::is_none")]
    pub via_ids: Option<Vec<String>>,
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
    /// only for a plain graph path (not for a route composed across systems)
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
    /// a bank card (EMV contactless): the adult fare, on MRT and on the Pink and Yellow lines
    #[serde(default)]
    pub emv: bool,
}

/// What the user ticked in "บัตรของฉัน".
#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct Pref {
    /// "adult" | "student" | "senior" | "child"
    pub who: String,
    pub cards: Cards,
    /// today, "YYYY-MM-DD" (empty: before 2027, as before the common fare)
    #[serde(default)]
    pub today: String,
    /// the common fare plan the user applied: "" none, "trip" (17-45 baht a trip), "day" (40 baht a day, Red and Purple)
    #[serde(default)]
    pub cap: String,
}

/// The common fare on a trip: what the gate charges, what the trip costs after the refund, and how much less than
/// the user's own cards it is.
#[derive(Debug, Clone, Serialize)]
pub struct Cap {
    pub save: i32,
    pub gate: i32,
    pub net: i32,
    pub refund: i32,
    pub used: bool,
}

const EMV_ALL: &str = "2027-01-01";
const CAP_FROM: &str = "2027-01-01";
const CAP_TO: &str = "2027-12-31";
const CAP: i32 = 45;
const DAY: i32 = 40;
const DAY_STUDENT: i32 = 30;

#[derive(Debug, Clone, Serialize)]
pub struct Part {
    pub op: String,
    pub from: String,
    pub to: String,
    pub card: String,
    pub price: i32,
    /// no card the user picked works here, so the single ticket (BTS) or token (MRT) was used
    pub fallback: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct Price {
    pub parts: Vec<Part>,
    pub missing: Vec<String>,
    pub total: Option<i32>,
    pub cap: Option<Cap>,
    pub day: Option<Cap>,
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

/// Ordered stations of each line, as (line id, stations). N6 (Sena Ruam) is not open, nor are Rama VI Bridge and
/// Bang Kruai (RW03, RW04) on the SRT Light Red Line.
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
        ("RN", rng("RN", 1, 10, true)), // SRT Dark Red: Krung Thep Aphiwat .. Rangsit
        ("RW", strs(&["RN01", "RW02", "RW05", "RW06"])), // SRT Light Red: Krung Thep Aphiwat .. Taling Chan
        ("ARL", rng("A", 1, 8, false)), // Airport Rail Link: Suvarnabhumi .. Phaya Thai
        ("BRT", rng("BRT", 1, 14, true)), // BRT: Sathorn .. Ratchaphruek
    ]
}

/// Walking interchanges between separate stations.
const WALK: [(&str, &str); 19] = [
    ("N17", "PK16"), ("E15", "YL23"), ("S7", "G1"), ("BL10", "PP16"), ("N8", "BL13"), ("N9", "BL14"),
    ("E4", "BL22"), ("S2", "BL26"), ("S12", "BL34"), ("YL01", "BL15"), ("PK01", "PP11"),
    ("RN01", "BL11"), ("RW02", "PP15"), ("RN06", "PK14"), ("A8", "N2"), ("A6", "BL21"), ("A4", "YL11"),
    ("BRT01", "S3"), ("BRT14", "S10"),
];

/// The operators whose stations a route priced by `op` may pass through (NET in core.js): BTS and BEM price their
/// trips over the BTS + MRT network (BTS's Sukhumvit <-> Yellow trips count the MRT stop Phahon Yothin - Lat Phrao);
/// SRT, ARL and BRT over their own lines. None: anywhere.
pub fn network(op: &str) -> Option<&'static [&'static str]> {
    match op {
        "BTS" | "MRT" => Some(&["BTS", "MRT"]),
        "SRT" => Some(&["SRT"]),
        "ARL" => Some(&["ARL"]),
        "BRT" => Some(&["BRT"]),
        _ => None,
    }
}

struct Edge {
    to: usize,
    line: Option<String>, // None = walking interchange
    cost: u64,
}

pub struct Net {
    pub data: Data,
    idx: HashMap<String, usize>,
    adj: Vec<Vec<Edge>>,
    /// each interchange both ways: (from station, to station, label)
    xi: Vec<(String, String, String)>,
    /// distances from a station over one operator's lines, by "op|station" (see [`Net::len`])
    dists: Mutex<HashMap<String, Vec<u64>>>,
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
        let xi = data.interchanges.iter().flat_map(|(x, y, l)| [(x.clone(), y.clone(), l.clone()), (y.clone(), x.clone(), l.clone())]).collect();
        Ok(Net { data, idx, adj, xi, dists: Mutex::new(HashMap::new()) })
    }

    pub fn station(&self, id: &str) -> Option<&Station> {
        self.idx.get(id).map(|&i| &self.data.stations[i])
    }

    fn p(&self, id: &str) -> [f64; 2] {
        let c = self.data.coords[id];
        [c.0 * W, c.1 * W]
    }

    /// the track's points then the end station, for drawing x -> y
    fn seg(&self, x: &str, y: &str) -> Vec<[f64; 2]> {
        let k1 = format!("{x}|{y}");
        let k2 = format!("{y}|{x}");
        let mut out: Vec<[f64; 2]> = if let Some(m) = self.data.track.get(&k1) {
            m.clone()
        } else if let Some(m) = self.data.track.get(&k2) {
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
        Some(Fare { single: g(0), student: g(1), adult: g(2), senior: g(3), child: None, mins: g(4), stops: g(5), transfers: g(6), token_by: None, est: g(7).is_some_and(|v| v != 0) })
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
            mins: g(8), stops: g(9), ..Default::default()
        })
    }

    /// SRT, ARL and BRT tables: [adult, student, senior, child, single, stops] (no travel times)
    fn table_fare(t: &HashMap<String, Vec<Option<i32>>>, a: &str, b: &str) -> Option<Fare> {
        if a == b {
            return Some(Fare { adult: Some(0), student: Some(0), senior: Some(0), child: Some(0), single: Some(0), mins: Some(0), stops: Some(0), ..Default::default() });
        }
        let r = Self::row(t, a, b)?;
        let g = |i: usize| r.get(i).copied().flatten();
        Some(Fare { adult: g(0), student: g(1), senior: g(2), child: g(3), single: g(4), mins: None, stops: g(5), ..Default::default() })
    }

    /// One operator's fare between two of its stations.
    pub fn op_fare(&self, op: &str, a: &str, b: &str) -> Option<Fare> {
        match op {
            "BTS" => self.bts_fare(a, b),
            "MRT" => self.mrt_fare(a, b),
            "SRT" => Self::table_fare(&self.data.srt, a, b),
            "ARL" => Self::table_fare(&self.data.arl, a, b),
            "BRT" => Self::table_fare(&self.data.brt, a, b),
            _ => None,
        }
    }

    fn sum(f1: &Fare, f2: &Fare) -> Fare {
        Fare {
            adult: add(f1.adult, f2.adult), student: add(f1.student, f2.student), senior: add(f1.senior, f2.senior),
            child: add(f1.child, f2.child), single: add(f1.single, f2.single), mins: add(f1.mins, f2.mins),
            est: f1.est || f2.est,
            ..Default::default()
        }
    }

    /// How good a total is for the passenger (smaller is better): their own price when known, else the adult price
    /// after every known one.
    fn rank(t: &Fare, who: &str) -> (u8, i32) {
        match t.get(who) {
            Some(v) => (0, v),
            None => (1, t.adult.unwrap_or(0)),
        }
    }

    /// Distance (rides + WALKCOST per walk) from `a` to every station, keeping to the `allowed` operators' stations
    /// (`dist` in route.js).
    pub fn dist(&self, a: &str, allowed: Option<&[&str]>) -> Vec<u64> {
        let n = self.data.stations.len();
        let mut d = vec![INF; n];
        let Some(&ia) = self.idx.get(a) else { return d };
        let mut done = vec![false; n];
        d[ia] = 0;
        loop {
            let mut u = None;
            let mut best = INF;
            for i in 0..n {
                if !done[i] && d[i] < best {
                    best = d[i];
                    u = Some(i);
                }
            }
            let Some(u) = u else { break };
            done[u] = true;
            for e in &self.adj[u] {
                if allowed.is_some_and(|ok| !ok.contains(&self.data.stations[e.to].op.as_str())) {
                    continue;
                }
                let nd = d[u] + e.cost;
                if nd < d[e.to] {
                    d[e.to] = nd;
                }
            }
        }
        d
    }

    /// How long a part is: stops ridden on the operator's own lines (None: no way on them).
    fn len(&self, op: &str, x: &str, y: &str) -> Option<i64> {
        if x == y {
            return Some(0);
        }
        let &iy = self.idx.get(y)?;
        let mut m = self.dists.lock().unwrap();
        let d = m.entry(format!("{op}|{x}")).or_insert_with(|| self.dist(x, Some(&[op])));
        (d[iy] != INF).then(|| d[iy] as i64)
    }

    /// Fare between two stations for a passenger (`who`: adult, student, senior, child or single). Within one
    /// operator, that operator's fare; between operators, the sum of each operator's fare, changing at interchanges:
    /// two systems, or three with one in between. The way taken is the shortest (stops ridden on each operator's own
    /// lines + WALKCOST per walk between systems; a trip within one operator may go out through another system and
    /// back when that is shorter; the operator's own fare for a trip on its own lines counts a walk shorter), or one
    /// at most WALKCOST longer that is cheaper for the passenger; then the shorter, then fewer systems, then the order
    /// of the interchanges in the data.
    pub fn fare(&self, a: &str, b: &str, who: &str) -> FareResult {
        let (Some(sa), Some(sb)) = (self.station(a), self.station(b)) else { return FareResult::missing() };
        let who = if who.is_empty() { "adult" } else { who };
        let op_of = |id: &str| self.station(id).map_or("", |s| s.op.as_str());
        let leg = |op: &str, from: &str, to: &str, f: Fare| FareLeg { op: op.into(), from: from.into(), to: to.into(), f };
        let mut cands: Vec<(i64, (u8, i32), FareResult)> = vec![];
        let mut consider = |legs: Vec<FareLeg>, via: Vec<String>, ids: Vec<String>| {
            let t = legs.iter().skip(1).fold(legs[0].f.clone(), |t, l| Self::sum(&t, &l.f));
            let mut len = 0i64;
            for (i, l) in legs.iter().enumerate() {
                let Some(d) = self.len(&l.op, &l.from, &l.to) else { return };
                len += d + if i > 0 { WALKCOST as i64 } else { 0 };
            }
            let k = Self::rank(&t, who);
            if legs.len() == 1 {
                if !t.est {
                    len -= WALKCOST as i64;
                }
                cands.push((len, k, FareResult { kind: "direct".into(), total: Some(t), legs, via: None, via_ids: None }));
            } else {
                cands.push((len, k, FareResult { kind: "cross".into(), total: Some(t), legs, via: Some(via), via_ids: Some(ids) }));
            }
        };
        if sa.op == sb.op {
            if let Some(f) = self.op_fare(&sa.op, a, b) {
                consider(vec![leg(&sa.op, a, b, f)], vec![], vec![]);
            }
        }
        for (x, y, l) in &self.xi {
            if op_of(x) != sa.op || op_of(y) != sb.op {
                continue;
            }
            let (Some(f1), Some(f2)) = (self.op_fare(&sa.op, a, x), self.op_fare(&sb.op, y, b)) else { continue };
            consider(vec![leg(&sa.op, a, x, f1), leg(&sb.op, y, b, f2)], vec![l.clone()], vec![x.clone(), y.clone()]);
        }
        for (x1, y1, l1) in &self.xi {
            let m = op_of(y1);
            if op_of(x1) != sa.op || m == sb.op {
                continue;
            }
            let Some(f1) = self.op_fare(&sa.op, a, x1) else { continue };
            for (x2, y2, l2) in &self.xi {
                if op_of(x2) != m || op_of(y2) != sb.op {
                    continue;
                }
                let (Some(f2), Some(f3)) = (self.op_fare(m, y1, x2), self.op_fare(&sb.op, y2, b)) else { continue };
                consider(
                    vec![leg(&sa.op, a, x1, f1.clone()), leg(m, y1, x2, f2), leg(&sb.op, y2, b, f3)],
                    vec![l1.clone(), l2.clone()],
                    vec![x1.clone(), y1.clone(), x2.clone(), y2.clone()],
                );
            }
        }
        let Some(min) = cands.iter().map(|c| c.0).min() else { return FareResult::missing() };
        // the shortest way, or one at most a walk longer that costs the passenger less (it takes about as long)
        let mut best: Option<(i64, (u8, i32), FareResult)> = None;
        for c in cands {
            if c.0 > min + WALKCOST as i64 {
                continue;
            }
            if best.as_ref().map_or(true, |b| (c.1, c.0) < (b.1, b.0)) {
                best = Some(c);
            }
        }
        best.map_or_else(FareResult::missing, |b| b.2)
    }

    // ------------------------------------------------------------ routes

    /// Cheapest path on the station graph (ride a stop = 1, walking interchange = WALKCOST); with `allowed`, only
    /// through those operators' stations (see [`network`]).
    pub fn path(&self, a: &str, b: &str, allowed: Option<&[&str]>) -> Option<Route> {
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
                if allowed.is_some_and(|ok| !ok.contains(&self.data.stations[e.to].op.as_str())) {
                    continue;
                }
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

    /// Drawn route: each operator's part over its own lines (as its length was measured), walking between systems.
    pub fn compose_route(&self, a: &str, b: &str, r: &FareResult) -> Option<Route> {
        if r.kind == "missing" {
            return self.path(a, b, None);
        }
        let mut legs: Vec<Leg> = vec![];
        for (i, l) in r.legs.iter().enumerate() {
            if i > 0 {
                let p = &r.legs[i - 1];
                legs.push(Leg { walk: true, line: None, from: p.to.clone(), to: l.from.clone(), stops: vec![], pts: vec![self.p(&p.to), self.p(&l.from)] });
            }
            if l.from != l.to {
                match self.path(&l.from, &l.to, Some(&[l.op.as_str()])) {
                    Some(q) => legs.extend(q.legs),
                    None => return self.path(a, b, None),
                }
            }
        }
        Some(Route { legs, rides: None, transfers: None })
    }

    // ------------------------------------------------------------ price for the user's cards

    /// Ways to pay one operator's part, as (card id, price). SRT and ARL: only the normal fare is known, so everyone
    /// pays that. BRT: cash, or a Rabbit card (students and seniors pay less with it).
    /// Whether a bank card (EMV contactless) pays for a part: MRT, and of the BTS lines only Pink and Yellow (a part
    /// keeping to one of them); from 1 Jan 2027 every BTS line.
    fn emv_ok(&self, op: &str, a: &str, b: &str, today: &str) -> bool {
        let on = |id: &str, l: &str| self.station(id).is_some_and(|s| s.lines.iter().any(|x| x == l));
        op == "MRT" || (op == "BTS" && (today >= EMV_ALL || ["4", "5"].iter().any(|l| on(a, l) && on(b, l))))
    }

    fn options(op: &str, f: &Fare, pref: &Pref, emv_ok: bool) -> Vec<(&'static str, i32)> {
        let (w, c) = (pref.who.as_str(), &pref.cards);
        let mut o = vec![];
        match op {
            "BTS" => {
                if let (true, Some(v)) = (c.bts_stored, f.get(w)) { o.push(("bts_stored", v)); }
                if let (true, Some(v)) = (c.bts_single, f.single) { o.push(("bts_single", v)); }
            }
            "MRT" => {
                if let (true, Some(v)) = (c.mrt_card, f.get(w)) { o.push(("mrt_card", v)); }
                if let (true, Some(v)) = (c.mrt_token, f.token_by.as_ref().and_then(|t| t.get(w))) { o.push(("mrt_token", v)); }
            }
            "BRT" => {
                if let (true, Some(v)) = (c.bts_stored, f.get(w)) { o.push(("bts_stored", v)); }
                if let Some(v) = f.single { o.push(("brt_cash", v)); }
            }
            "SRT" | "ARL" => {
                if let Some(v) = f.get(w) { o.push((if op == "SRT" { "srt_fare" } else { "arl_fare" }, v)); }
            }
            _ => {}
        }
        if let (true, true, Some(v)) = (pref.cards.emv, emv_ok, f.adult) { o.push(("emv", v)); }
        o
    }

    /// Each operator leg uses the cheapest ticket the user holds. If none of their cards works on BTS or MRT,
    /// they buy a single ticket (BTS) or a token (MRT) at the station, which anyone can.
    pub fn price_for(&self, r: &FareResult, pref: &Pref) -> Price {
        let (mut parts, mut missing) = (vec![], vec![]);
        for l in r.legs.iter().filter(|l| l.from != l.to) {
            let emv_ok = self.emv_ok(&l.op, &l.from, &l.to, &pref.today);
            let mut o = Self::options(&l.op, &l.f, pref, emv_ok);
            let fallback = o.is_empty();
            if fallback {
                let any = Pref { who: pref.who.clone(), cards: Cards { bts_stored: false, bts_single: true, mrt_card: false, mrt_token: true, emv: false }, today: String::new(), cap: String::new() };
                o = Self::options(&l.op, &l.f, &any, emv_ok);
                if o.is_empty() {
                    // no token for them (students on MRT): the adult one
                    let adult = Pref { who: "adult".into(), cards: Cards { bts_stored: false, bts_single: true, mrt_card: false, mrt_token: true, emv: false }, today: String::new(), cap: String::new() };
                    o = Self::options(&l.op, &l.f, &adult, emv_ok);
                }
            }
            let Some(&first) = o.first() else { missing.push(l.op.clone()); continue };
            let best = o.iter().skip(1).fold(first, |x, &y| if y.1 < x.1 { y } else { x });
            parts.push(Part { op: l.op.clone(), from: l.from.clone(), to: l.to.clone(), card: best.0.into(), price: best.1, fallback });
        }
        let total = if missing.is_empty() { Some(parts.iter().map(|p| p.price).sum()) } else { None };
        let cap = self.cap_for(r, pref, &parts, total);
        let day = self.day_for(r, pref, total);
        let pick = match pref.cap.as_str() {
            "trip" => cap.as_ref(),
            "day" => day.as_ref(),
            _ => None,
        };
        let used = |o: &Option<(Cap, Vec<Part>, i32)>, k: &str| o.as_ref().map(|c| Cap { used: pref.cap == k, ..c.0.clone() });
        let (cap_pub, day_pub) = (used(&cap, "trip"), used(&day, "day"));
        match pick {
            Some((_, p, t)) => Price { parts: p.clone(), missing: vec![], total: Some(*t), cap: cap_pub, day: day_pub },
            None => Price { parts, missing, total, cap: cap_pub, day: day_pub },
        }
    }

    fn in_period(pref: &Pref) -> bool {
        let td = pref.today.as_str();
        td >= CAP_FROM && td <= CAP_TO
    }

    /// The common fare (1 Jan - 31 Dec 2027, Thai nationals with an EMV card registered in Pao Tang, one plan per
    /// person): plan 1 caps a trip on every line but BRT at 45 baht, plan 2 caps a whole day on the Red and Purple
    /// lines at 40. The gate charges the operators' own fares on the registered card (a Mangmoom EMV card pays MRT by
    /// passenger type, any EMV card the adult fare on BTS; SRT and ARL their one fare) and the rest is refunded.
    /// What the gate charges on that card, leg by leg; BRT keeps the user's own ticket. None if a fare is missing.
    fn emv_legs(&self, r: &FareResult, pref: &Pref, normal: &[Part]) -> Option<(Vec<Part>, i32, i32)> {
        let w = pref.who.as_str();
        let (mut parts, mut gate, mut other) = (vec![], 0, 0);
        for l in r.legs.iter().filter(|l| l.from != l.to) {
            if l.op == "BRT" {
                let p = normal.iter().find(|x| x.op == "BRT" && x.from == l.from && x.to == l.to)?;
                other += p.price;
                parts.push(p.clone());
                continue;
            }
            let (card, v) = match l.op.as_str() {
                "MRT" => match (pref.cards.mrt_card, l.f.get(w)) {
                    (true, Some(v)) => ("mrt_card", Some(v)),
                    _ => ("emv", l.f.adult),
                },
                "BTS" => ("emv", l.f.adult),
                _ => ("emv", l.f.get(w)),
            };
            let v = v?;
            gate += v;
            parts.push(Part { op: l.op.clone(), from: l.from.clone(), to: l.to.clone(), card: card.into(), price: v, fallback: false });
        }
        Some((parts, gate, other))
    }

    /// Plan 1, offered only when it caps the trip (more than 45 at the gate) and costs less than the user's own cards.
    fn cap_for(&self, r: &FareResult, pref: &Pref, normal: &[Part], normal_total: Option<i32>) -> Option<(Cap, Vec<Part>, i32)> {
        if !Self::in_period(pref) {
            return None;
        }
        let normal_total = normal_total?;
        let (parts, gate, other) = self.emv_legs(r, pref, normal)?;
        if gate <= CAP {
            return None;
        }
        let total = CAP + other;
        let save = normal_total - total;
        (save > 0).then(|| (Cap { save, gate, net: CAP, refund: gate - CAP, used: false }, parts, total))
    }

    /// Plan 2, for a trip only on the Red lines (SRT) and the Purple line: this trip costs at most 40, and so does the
    /// whole day. Offered when a same-day return costs less than the user's own cards (save is for the return trip).
    fn day_for(&self, r: &FareResult, pref: &Pref, normal_total: Option<i32>) -> Option<(Cap, Vec<Part>, i32)> {
        if !Self::in_period(pref) {
            return None;
        }
        let normal_total = normal_total?;
        let on = |id: &str| self.station(id).is_some_and(|s| s.lines.iter().any(|x| x == "PP"));
        let mut legs = r.legs.iter().filter(|l| l.from != l.to).peekable();
        legs.peek()?;
        if !legs.all(|l| l.op == "SRT" || (l.op == "MRT" && on(&l.from) && on(&l.to))) {
            return None;
        }
        let (parts, gate, _) = self.emv_legs(r, pref, &[])?;
        let max = if pref.who == "student" { DAY_STUDENT } else { DAY };
        let net = gate.min(max);
        let save = 2 * normal_total - max;
        (save > 0).then(|| (Cap { save, gate, net, refund: gate - net, used: false }, parts, net))
    }

    pub fn plan(&self, a: &str, b: &str, pref: &Pref) -> Option<Plan> {
        if self.station(a).is_none() || self.station(b).is_none() || a == b {
            return None;
        }
        let fare = self.fare(a, b, &pref.who);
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
        Pref { who: who.into(), cards: Cards { bts_stored: true, bts_single: false, mrt_card: true, mrt_token: false, emv: false }, today: String::new(), cap: String::new() }
    }

    #[test]
    fn the_common_fare_caps_a_trip_at_45_in_2027_only() {
        // Asok -> Suvarnabhumi: MRT 17 + ARL 35 = 52 at the gate
        let at = |today: &str, cap_use: bool| net().plan("E4", "A1", &Pref { today: today.into(), cap: if cap_use { "trip".into() } else { String::new() }, ..pref("adult") }).unwrap().price.unwrap();
        let before = at("2026-12-31", true);
        assert_eq!((before.total, before.cap.is_none()), (Some(52), true));
        let offered = at("2027-01-01", false);
        let c = offered.cap.unwrap();
        assert_eq!((offered.total, c.save, c.gate, c.refund, c.used), (Some(52), 7, 52, 7, false));
        let used = at("2027-12-31", true);
        assert_eq!((used.total, used.cap.unwrap().used, used.parts[1].card.as_str()), (Some(45), true, "emv"));
        assert!(at("2028-01-01", true).cap.is_none());
        // a trip of 45 or less is not capped (MRT Tao Poon -> Si Lom: 44)
        assert!(net().plan("BL10", "BL26", &Pref { today: "2027-06-01".into(), cap: "trip".into(), ..pref("adult") }).unwrap().price.unwrap().cap.is_none());
    }

    #[test]
    fn the_day_plan_caps_red_and_purple_at_40() {
        // Rangsit -> Khlong Bang Phai: SRT + MRT Purple
        let at = |cap: &str| net().plan("RN10", "PP01", &Pref { today: "2027-03-01".into(), cap: cap.into(), ..pref("adult") }).unwrap().price.unwrap();
        let free = at("");
        let d = free.day.clone().unwrap();
        assert_eq!((free.total, d.net, d.used), (Some(84), 40, false));
        let used = at("day");
        assert_eq!((used.total, used.day.unwrap().used, used.cap.unwrap().used), (Some(40), true, false));
        let student = net().plan("RN10", "PP01", &Pref { today: "2027-03-01".into(), cap: "day".into(), ..pref("student") }).unwrap().price.unwrap();
        assert_eq!(student.total, Some(30));
        // a trip that leaves the Red and Purple lines gets no day plan
        assert!(net().plan("RN10", "BL10", &Pref { today: "2027-03-01".into(), cap: "day".into(), ..pref("adult") }).unwrap().price.unwrap().day.is_none());
    }

    fn ids(v: &[&str]) -> Option<Vec<String>> {
        Some(v.iter().map(|s| s.to_string()).collect())
    }

    #[test]
    fn mrt_tao_poon_to_si_lom_matches_bem() {
        // values shown by metro.bemplc.co.th for BL10 -> BL26
        let r = net().fare("BL10", "BL26", "adult");
        let t = r.total.unwrap();
        assert_eq!((t.adult, t.student, t.senior, t.child), (Some(44), Some(40), Some(22), Some(22)));
    }

    #[test]
    fn srt_red_and_airport_rail_link_use_their_tables() {
        // Rangsit -> Krung Thep Aphiwat (the table's Bang Sue): 42; Krung Thep Aphiwat -> Taling Chan: 35
        let t = net().fare("RN10", "RN01", "adult").total.unwrap();
        assert_eq!((t.adult, t.senior, t.stops), (Some(42), Some(42), Some(9)));
        assert_eq!(net().fare("RN01", "RW06", "adult").total.unwrap().adult, Some(35));
        // Phaya Thai -> Suvarnabhumi: 45; next station: 15
        assert_eq!(net().fare("A8", "A1", "adult").total.unwrap().adult, Some(45));
        assert_eq!(net().fare("A2", "A1", "adult").total.unwrap().adult, Some(15));
    }

    #[test]
    fn brt_is_15_and_11_for_students_with_rabbit() {
        let with_rabbit = net().plan("BRT01", "BRT14", &pref("student")).unwrap().price.unwrap();
        assert_eq!((with_rabbit.total, with_rabbit.parts[0].card.as_str()), (Some(11), "bts_stored"));
        let mut p = pref("student");
        p.cards.bts_stored = false;
        let cash = net().plan("BRT01", "BRT14", &p).unwrap().price.unwrap();
        assert_eq!((cash.total, cash.parts[0].card.as_str()), (Some(15), "brt_cash"));
        assert_eq!(net().plan("BRT01", "BRT14", &pref("adult")).unwrap().price.unwrap().total, Some(15));
    }

    #[test]
    fn bts_fares_the_site_got_wrong_are_the_lines_summed() {
        // the site priced Khu Khot -> Si Iam without the MRT and Yellow parts (45); no fare from Krung Thon Buri
        let t = net().fare("N24", "E15", "adult").total.unwrap();
        assert_eq!(t.adult, Some(65));
        assert_eq!(net().fare("G1", "N8", "adult").total.unwrap().adult, Some(47));
        // no BTS track joins Yellow and Sukhumvit at Lat Phrao: Yellow -> Mo Chit changes to the MRT there
        let r = net().fare("YL12", "N8", "adult");
        assert_eq!((r.total.unwrap().adult, r.via_ids), (Some(65), ids(&["YL01", "BL15", "BL13", "N8"])));
        // fares the site got right are not marked
        assert!(!net().fare("N8", "E4", "adult").total.unwrap().est);
    }

    #[test]
    fn three_systems_brt_bts_mrt() {
        // BRT has no MRT interchange: BRT to Sathorn, BTS Chong Nonsi -> Sala Daeng, MRT Si Lom -> Tao Poon
        let r = net().fare("BRT05", "BL10", "adult");
        assert_eq!(r.kind, "cross");
        assert_eq!(r.legs.iter().map(|l| l.op.as_str()).collect::<Vec<_>>(), ["BRT", "BTS", "MRT"]);
        assert_eq!(r.via_ids, ids(&["BRT01", "S3", "S2", "BL26"]));
    }

    #[test]
    fn the_shortest_way_is_taken() {
        // Khu Khot -> Don Mueang: the Pink line to Lak Si and the SRT Red, for every passenger
        assert_eq!(net().fare("N24", "RN02", "adult").via_ids, ids(&["PK14", "RN06"]));
        assert_eq!(net().fare("N24", "RN02", "senior").via_ids, ids(&["PK14", "RN06"]));
        // Phetchaburi -> Min Buri Market: Blue, Sukhumvit, Pink; not round by Tao Poon and the Purple line
        assert_eq!(net().fare("BL21", "PK29", "adult").legs.iter().map(|l| l.op.as_str()).collect::<Vec<_>>(), ["MRT", "BTS"]);
        // Chatuchak Park -> Asok stays on BTS at the site's fare rather than a cheaper detour through the MRT
        assert_eq!(net().fare("N14", "E4", "adult").kind, "direct");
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
