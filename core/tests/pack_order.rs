//! Packs written by hand, entry by entry, in orders `git pack-objects` does
//! not usually write but the indexer handles.

use palimpsest_core::pack::{Pack, PackIndexer};
use palimpsest_core::source::Oid;

/// zlib data with one stored (uncompressed) block.
fn zlib_stored(data: &[u8]) -> Vec<u8> {
    assert!(data.len() < 0xffff);
    let mut out = vec![0x78, 0x01, 0x01];
    let len = data.len() as u16;
    out.extend_from_slice(&len.to_le_bytes());
    out.extend_from_slice(&(!len).to_le_bytes());
    out.extend_from_slice(data);
    let (mut a, mut b) = (1u32, 0u32);
    for &x in data {
        a = (a + x as u32) % 65521;
        b = (b + a) % 65521;
    }
    out.extend_from_slice(&((b << 16) | a).to_be_bytes());
    out
}

/// A pack entry's type-and-size header.
fn entry_header(kind: u8, size: usize) -> Vec<u8> {
    let mut out = Vec::new();
    let mut b = (kind << 4) | (size & 0x0f) as u8;
    let mut rest = size >> 4;
    while rest > 0 {
        out.push(b | 0x80);
        b = (rest & 0x7f) as u8;
        rest >>= 7;
    }
    out.push(b);
    out
}

/// The OFS_DELTA distance encoding.
fn ofs_encoding(mut back: usize) -> Vec<u8> {
    let mut bytes = vec![(back & 0x7f) as u8];
    back >>= 7;
    while back > 0 {
        back -= 1;
        bytes.push(0x80 | (back & 0x7f) as u8);
        back >>= 7;
    }
    bytes.reverse();
    bytes
}

fn varint(mut n: usize) -> Vec<u8> {
    let mut out = Vec::new();
    loop {
        let b = (n & 0x7f) as u8;
        n >>= 7;
        if n == 0 {
            out.push(b);
            return out;
        }
        out.push(b | 0x80);
    }
}

/// A delta that copies all of `base` and appends `extra`.
fn append_delta(base: &[u8], extra: &[u8]) -> Vec<u8> {
    let mut d = varint(base.len());
    d.extend(varint(base.len() + extra.len()));
    // Copy from offset 0, `base.len()` bytes (one size byte).
    assert!(base.len() < 256 && !base.is_empty());
    d.extend([0x90, base.len() as u8]);
    d.push(extra.len() as u8);
    d.extend_from_slice(extra);
    d
}

fn blob_id(data: &[u8]) -> [u8; 20] {
    let mut h = sha1_smol::Sha1::new();
    h.update(format!("blob {}\0", data.len()).as_bytes());
    h.update(data);
    h.digest().bytes()
}

struct PackWriter {
    out: Vec<u8>,
    count: u32,
}

impl PackWriter {
    fn new() -> Self {
        PackWriter {
            out: b"PACK\0\0\0\x02\0\0\0\0".to_vec(),
            count: 0,
        }
    }
    /// Adds an entry; returns where it starts.
    fn add(&mut self, kind: u8, size: usize, base: &[u8], payload: &[u8]) -> usize {
        let at = self.out.len();
        self.out.extend(entry_header(kind, size));
        self.out.extend_from_slice(base);
        self.out.extend(zlib_stored(payload));
        self.count += 1;
        at
    }
    fn finish(mut self) -> Vec<u8> {
        self.out[8..12].copy_from_slice(&self.count.to_be_bytes());
        // The trailing checksum is not checked by the indexer.
        self.out.extend([0u8; 20]);
        self.out
    }
}

/// Entry 0 is a REF_DELTA whose base (a blob) comes later in the pack, at
/// entry 2; entry 1 is an OFS_DELTA on entry 0. Entry 0 waits for its base,
/// and entry 1 waits along with it.
#[test]
fn an_ofs_delta_on_a_deferred_ref_delta_is_indexed() {
    let base = b"hello base\n".to_vec();
    let r0: Vec<u8> = [base.as_slice(), b"r0"].concat();
    let r1: Vec<u8> = [r0.as_slice(), b"r1"].concat();

    let mut w = PackWriter::new();
    let d0 = append_delta(&base, b"r0");
    let at0 = w.add(7, d0.len(), &blob_id(&base), &d0);
    let d1 = append_delta(&r0, b"r1");
    let at1_guess = w.out.len();
    w.add(6, d1.len(), &ofs_encoding(at1_guess - at0), &d1);
    w.add(3, base.len(), &[], &base);
    let pack = w.finish();

    let indexed = Pack::index(pack, &mut |_, _| {});
    let pack = indexed.expect("every base is in the pack, so it indexes");
    for (want, data) in [("base", &base), ("r0", &r0), ("r1", &r1)] {
        assert!(pack.contains(&Oid(blob_id(data))), "{want} is indexed");
    }
}

/// A REF_DELTA whose base comes later, with nothing on top of it.
#[test]
fn a_ref_delta_before_its_base_is_indexed() {
    let base = b"hello base\n".to_vec();
    let r0: Vec<u8> = [base.as_slice(), b"r0"].concat();
    let mut w = PackWriter::new();
    let d0 = append_delta(&base, b"r0");
    w.add(7, d0.len(), &blob_id(&base), &d0);
    w.add(3, base.len(), &[], &base);
    let pack = Pack::index(w.finish(), &mut |_, _| {}).unwrap();
    assert!(pack.contains(&Oid(blob_id(&r0))));
}

/// Stepping the same pack one entry at a time indexes it too.
#[test]
fn stepped_indexing_of_the_same_pack() {
    let base = b"hello base\n".to_vec();
    let r0: Vec<u8> = [base.as_slice(), b"r0"].concat();
    let mut w = PackWriter::new();
    let d0 = append_delta(&base, b"r0");
    let at0 = w.add(7, d0.len(), &blob_id(&base), &d0);
    let d1 = append_delta(&r0, b"r1");
    let at1 = w.out.len();
    w.add(6, d1.len(), &ofs_encoding(at1 - at0), &d1);
    w.add(3, base.len(), &[], &base);
    let mut ix = PackIndexer::new(w.finish()).unwrap();
    let mut result = Ok(false);
    for _ in 0..100 {
        result = ix.step(1);
        if !matches!(result, Ok(false)) {
            break;
        }
    }
    assert!(
        matches!(result, Ok(true)),
        "indexing finishes: {:?}",
        result.err().map(|e| e.to_string())
    );
}
