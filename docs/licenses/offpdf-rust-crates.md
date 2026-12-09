# OffPDF — Cargo.lock licence audit

Generated: 2026-11-22T09:00:50.821Z

Source: `acquisitions/offpdf/src-tauri/Cargo.lock` (596 entries) plus
crates.io version metadata. Cargo is not installed on this machine, so this
is a metadata audit, not a build-time `cargo license` run.

## Summary

- Cargo.lock entries: **596**
- Unique crates: **596**
- permissive: **588**
- weak-copyleft: **8**
- Licences not resolved: **0**

## Flagged crates

| Crate | Version | Licence | Classification |
| --- | --- | --- | --- |
| cssparser | 0.36.0 | MPL-2.0 | weak-copyleft |
| cssparser-macros | 0.6.1 | MPL-2.0 | weak-copyleft |
| dtoa-short | 0.3.5 | MPL-2.0 | weak-copyleft |
| heif-rs | 26.7.0 | Apache-2.0 (vendored; statically links LGPL libheif/libde265 and GPL-capable x265) | weak-copyleft |
| option-ext | 0.2.0 | MPL-2.0 | weak-copyleft |
| r-efi | 5.3.0 | MIT OR Apache-2.0 OR LGPL-2.1-or-later | weak-copyleft |
| r-efi | 6.0.0 | MIT OR Apache-2.0 OR LGPL-2.1-or-later | weak-copyleft |
| selectors | 0.36.1 | MPL-2.0 | weak-copyleft |

## Native tools bundled by OffPDF

- qpdf — Apache-2.0
- Poppler (`pdftoppm`, `pdftotext`) — GPL-2.0-or-later
- Tesseract — Apache-2.0 (check tessdata language data separately)
- LibreOffice — MPL-2.0 / LGPL-3.0 (optional)
- libheif via vendored `heif-rs` - LGPL-3.0 (static linking conditions)
- libde265 - LGPL-3.0
- x265 (statically linked by `heif-rs`) - **GPL-2.0 or commercial**
- PDF.js / standard fonts - Apache-2.0 / OFL / Foxit licences as shipped

**Poppler is GPL; x265 is GPL/commercial. A distributable APOS build must not
bundle either without compliance or a commercial licence. libheif/libde265 are
LGPL and require linkage/source review. The Cargo metadata audit alone does not
clear the native stack.**

## Full table

| Crate | Version | Licence | Classification |
| --- | --- | --- | --- |
| adler2 | 2.0.1 | 0BSD OR MIT OR Apache-2.0 | permissive |
| aho-corasick | 1.1.4 | Unlicense OR MIT | permissive |
| aligned | 0.4.3 | MIT OR Apache-2.0 | permissive |
| aligned-vec | 0.6.4 | MIT | permissive |
| alloc-no-stdlib | 2.0.4 | BSD-3-Clause | permissive |
| alloc-stdlib | 0.2.4 | BSD-3-Clause | permissive |
| android_system_properties | 0.1.5 | MIT/Apache-2.0 | permissive |
| anyhow | 1.0.102 | MIT OR Apache-2.0 | permissive |
| arbitrary | 1.4.2 | MIT OR Apache-2.0 | permissive |
| arg_enum_proc_macro | 0.3.4 | MIT | permissive |
| arrayvec | 0.7.8 | MIT OR Apache-2.0 | permissive |
| as-slice | 0.2.1 | MIT OR Apache-2.0 | permissive |
| async-broadcast | 0.7.2 | MIT OR Apache-2.0 | permissive |
| async-channel | 2.5.0 | Apache-2.0 OR MIT | permissive |
| async-executor | 1.14.0 | Apache-2.0 OR MIT | permissive |
| async-io | 2.6.0 | Apache-2.0 OR MIT | permissive |
| async-lock | 3.4.2 | Apache-2.0 OR MIT | permissive |
| async-process | 2.5.0 | Apache-2.0 OR MIT | permissive |
| async-recursion | 1.1.1 | MIT OR Apache-2.0 | permissive |
| async-signal | 0.2.14 | Apache-2.0 OR MIT | permissive |
| async-task | 4.7.1 | Apache-2.0 OR MIT | permissive |
| async-trait | 0.1.89 | MIT OR Apache-2.0 | permissive |
| atk | 0.18.2 | MIT | permissive |
| atk-sys | 0.18.2 | MIT | permissive |
| atomic-waker | 1.1.2 | Apache-2.0 OR MIT | permissive |
| autocfg | 1.5.1 | Apache-2.0 OR MIT | permissive |
| av-scenechange | 0.14.1 | MIT | permissive |
| av1-grain | 0.2.5 | BSD-2-Clause | permissive |
| avif-serialize | 0.8.9 | BSD-3-Clause | permissive |
| base64 | 0.21.7 | MIT OR Apache-2.0 | permissive |
| base64 | 0.22.1 | MIT OR Apache-2.0 | permissive |
| bindgen | 0.72.1 | BSD-3-Clause | permissive |
| bit_field | 0.10.3 | Apache-2.0/MIT | permissive |
| bit-set | 0.8.0 | Apache-2.0 OR MIT | permissive |
| bit-vec | 0.8.0 | Apache-2.0 OR MIT | permissive |
| bitflags | 1.3.2 | MIT/Apache-2.0 | permissive |
| bitflags | 2.13.0 | MIT OR Apache-2.0 | permissive |
| bitstream-io | 4.10.0 | MIT/Apache-2.0 | permissive |
| block-buffer | 0.10.4 | MIT OR Apache-2.0 | permissive |
| block2 | 0.6.2 | MIT | permissive |
| blocking | 1.6.2 | Apache-2.0 OR MIT | permissive |
| brotli | 8.0.4 | BSD-3-Clause AND MIT | permissive |
| brotli-decompressor | 5.0.3 | BSD-3-Clause/MIT | permissive |
| bs58 | 0.5.1 | MIT/Apache-2.0 | permissive |
| built | 0.8.1 | MIT | permissive |
| bumpalo | 3.20.3 | MIT OR Apache-2.0 | permissive |
| bytemuck | 1.25.0 | Zlib OR Apache-2.0 OR MIT | permissive |
| byteorder | 1.5.0 | Unlicense OR MIT | permissive |
| byteorder-lite | 0.1.0 | Unlicense OR MIT | permissive |
| bytes | 1.11.1 | MIT | permissive |
| cairo-rs | 0.18.5 | MIT | permissive |
| cairo-sys-rs | 0.18.2 | MIT | permissive |
| camino | 1.2.2 | MIT OR Apache-2.0 | permissive |
| cargo_metadata | 0.19.2 | MIT | permissive |
| cargo_toml | 0.22.3 | Apache-2.0 OR MIT | permissive |
| cargo-platform | 0.1.9 | MIT OR Apache-2.0 | permissive |
| cc | 1.2.64 | MIT OR Apache-2.0 | permissive |
| cesu8 | 1.1.0 | Apache-2.0/MIT | permissive |
| cexpr | 0.6.0 | Apache-2.0/MIT | permissive |
| cfb | 0.7.3 | MIT | permissive |
| cfg-expr | 0.15.8 | MIT OR Apache-2.0 | permissive |
| cfg-if | 1.0.4 | MIT OR Apache-2.0 | permissive |
| chrono | 0.4.45 | MIT OR Apache-2.0 | permissive |
| clang-sys | 1.8.1 | Apache-2.0 | permissive |
| color_quant | 1.1.0 | MIT | permissive |
| combine | 4.6.7 | MIT | permissive |
| concurrent-queue | 2.5.0 | Apache-2.0 OR MIT | permissive |
| cookie | 0.18.1 | MIT OR Apache-2.0 | permissive |
| core-foundation | 0.10.1 | MIT OR Apache-2.0 | permissive |
| core-foundation-sys | 0.8.7 | MIT OR Apache-2.0 | permissive |
| core-graphics | 0.25.0 | MIT OR Apache-2.0 | permissive |
| core-graphics-types | 0.2.0 | MIT OR Apache-2.0 | permissive |
| cpufeatures | 0.2.17 | MIT OR Apache-2.0 | permissive |
| crc32fast | 1.5.0 | MIT OR Apache-2.0 | permissive |
| crossbeam-channel | 0.5.15 | MIT OR Apache-2.0 | permissive |
| crossbeam-deque | 0.8.6 | MIT OR Apache-2.0 | permissive |
| crossbeam-epoch | 0.9.18 | MIT OR Apache-2.0 | permissive |
| crossbeam-utils | 0.8.21 | MIT OR Apache-2.0 | permissive |
| crunchy | 0.2.4 | MIT | permissive |
| crypto-common | 0.1.7 | MIT OR Apache-2.0 | permissive |
| cssparser | 0.36.0 | MPL-2.0 | weak-copyleft |
| cssparser-macros | 0.6.1 | MPL-2.0 | weak-copyleft |
| ctor | 0.8.0 | Apache-2.0 OR MIT | permissive |
| ctor-proc-macro | 0.0.7 | Apache-2.0 OR MIT | permissive |
| darling | 0.23.0 | MIT | permissive |
| darling_core | 0.23.0 | MIT | permissive |
| darling_macro | 0.23.0 | MIT | permissive |
| dbus | 0.9.11 | Apache-2.0/MIT | permissive |
| deranged | 0.5.8 | MIT OR Apache-2.0 | permissive |
| derive_more | 2.1.1 | MIT | permissive |
| derive_more-impl | 2.1.1 | MIT | permissive |
| digest | 0.10.7 | MIT OR Apache-2.0 | permissive |
| dirs | 6.0.0 | MIT OR Apache-2.0 | permissive |
| dirs-sys | 0.5.0 | MIT OR Apache-2.0 | permissive |
| dispatch2 | 0.3.1 | Zlib OR Apache-2.0 OR MIT | permissive |
| displaydoc | 0.2.6 | MIT OR Apache-2.0 | permissive |
| dlopen2 | 0.8.2 | MIT | permissive |
| dlopen2_derive | 0.4.3 | MIT | permissive |
| dom_query | 0.27.0 | MIT | permissive |
| dpi | 0.1.2 | Apache-2.0 AND MIT | permissive |
| dtoa | 1.0.11 | MIT OR Apache-2.0 | permissive |
| dtoa-short | 0.3.5 | MPL-2.0 | weak-copyleft |
| dtor | 0.3.0 | Apache-2.0 OR MIT | permissive |
| dtor-proc-macro | 0.0.6 | Apache-2.0 OR MIT | permissive |
| dunce | 1.0.5 | CC0-1.0 OR MIT-0 OR Apache-2.0 | permissive |
| dyn-clone | 1.0.20 | MIT OR Apache-2.0 | permissive |
| either | 1.16.0 | MIT OR Apache-2.0 | permissive |
| embed_plist | 1.2.2 | MIT OR Apache-2.0 | permissive |
| embed-resource | 3.0.9 | MIT | permissive |
| encoding_rs | 0.8.35 | (Apache-2.0 OR MIT) AND BSD-3-Clause | permissive |
| endi | 1.1.1 | MIT | permissive |
| enumflags2 | 0.7.12 | MIT OR Apache-2.0 | permissive |
| enumflags2_derive | 0.7.12 | MIT OR Apache-2.0 | permissive |
| equator | 0.4.2 | MIT | permissive |
| equator-macro | 0.4.2 | MIT | permissive |
| equivalent | 1.0.2 | Apache-2.0 OR MIT | permissive |
| erased-serde | 0.4.10 | MIT OR Apache-2.0 | permissive |
| errno | 0.3.14 | MIT OR Apache-2.0 | permissive |
| event-listener | 5.4.1 | Apache-2.0 OR MIT | permissive |
| event-listener-strategy | 0.5.4 | Apache-2.0 OR MIT | permissive |
| exr | 1.74.2 | BSD-3-Clause | permissive |
| fastrand | 2.4.1 | Apache-2.0 OR MIT | permissive |
| fax | 0.2.7 | MIT | permissive |
| fdeflate | 0.3.7 | MIT OR Apache-2.0 | permissive |
| field-offset | 0.3.6 | MIT OR Apache-2.0 | permissive |
| find-msvc-tools | 0.1.9 | MIT OR Apache-2.0 | permissive |
| flate2 | 1.1.9 | MIT OR Apache-2.0 | permissive |
| fnv | 1.0.7 | Apache-2.0 / MIT | permissive |
| foldhash | 0.1.5 | Zlib | permissive |
| foldhash | 0.2.0 | Zlib | permissive |
| foreign-types | 0.5.0 | MIT/Apache-2.0 | permissive |
| foreign-types-macros | 0.2.3 | MIT/Apache-2.0 | permissive |
| foreign-types-shared | 0.3.1 | MIT/Apache-2.0 | permissive |
| form_urlencoded | 1.2.2 | MIT OR Apache-2.0 | permissive |
| fs2 | 0.4.3 | MIT/Apache-2.0 | permissive |
| futures-channel | 0.3.32 | MIT OR Apache-2.0 | permissive |
| futures-core | 0.3.32 | MIT OR Apache-2.0 | permissive |
| futures-executor | 0.3.32 | MIT OR Apache-2.0 | permissive |
| futures-io | 0.3.32 | MIT OR Apache-2.0 | permissive |
| futures-lite | 2.6.1 | Apache-2.0 OR MIT | permissive |
| futures-macro | 0.3.32 | MIT OR Apache-2.0 | permissive |
| futures-sink | 0.3.32 | MIT OR Apache-2.0 | permissive |
| futures-task | 0.3.32 | MIT OR Apache-2.0 | permissive |
| futures-util | 0.3.32 | MIT OR Apache-2.0 | permissive |
| gdk | 0.18.2 | MIT | permissive |
| gdk-pixbuf | 0.18.5 | MIT | permissive |
| gdk-pixbuf-sys | 0.18.0 | MIT | permissive |
| gdk-sys | 0.18.2 | MIT | permissive |
| gdkwayland-sys | 0.18.2 | MIT | permissive |
| gdkx11 | 0.18.2 | MIT | permissive |
| gdkx11-sys | 0.18.2 | MIT | permissive |
| generic-array | 0.14.7 | MIT | permissive |
| getrandom | 0.2.17 | MIT OR Apache-2.0 | permissive |
| getrandom | 0.3.4 | MIT OR Apache-2.0 | permissive |
| getrandom | 0.4.2 | MIT OR Apache-2.0 | permissive |
| gif | 0.14.2 | MIT OR Apache-2.0 | permissive |
| gio | 0.18.4 | MIT | permissive |
| gio-sys | 0.18.1 | MIT | permissive |
| glib | 0.18.5 | MIT | permissive |
| glib-macros | 0.18.5 | MIT | permissive |
| glib-sys | 0.18.1 | MIT | permissive |
| glob | 0.3.3 | MIT OR Apache-2.0 | permissive |
| gobject-sys | 0.18.0 | MIT | permissive |
| gtk | 0.18.2 | MIT | permissive |
| gtk-sys | 0.18.2 | MIT | permissive |
| gtk3-macros | 0.18.2 | MIT | permissive |
| half | 2.7.1 | MIT OR Apache-2.0 | permissive |
| hashbrown | 0.12.3 | MIT OR Apache-2.0 | permissive |
| hashbrown | 0.15.5 | MIT OR Apache-2.0 | permissive |
| hashbrown | 0.17.1 | MIT OR Apache-2.0 | permissive |
| heck | 0.4.1 | MIT OR Apache-2.0 | permissive |
| heck | 0.5.0 | MIT OR Apache-2.0 | permissive |
| heif-rs | 26.7.0 | Apache-2.0 (vendored; statically links LGPL libheif/libde265 and GPL-capable x265) | weak-copyleft |
| hermit-abi | 0.5.2 | MIT OR Apache-2.0 | permissive |
| hex | 0.4.3 | MIT OR Apache-2.0 | permissive |
| html5ever | 0.38.0 | MIT OR Apache-2.0 | permissive |
| http | 1.4.2 | MIT OR Apache-2.0 | permissive |
| http-body | 1.0.1 | MIT | permissive |
| http-body-util | 0.1.3 | MIT | permissive |
| httparse | 1.10.1 | MIT OR Apache-2.0 | permissive |
| hyper | 1.10.1 | MIT | permissive |
| hyper-util | 0.1.20 | MIT | permissive |
| iana-time-zone | 0.1.65 | MIT OR Apache-2.0 | permissive |
| iana-time-zone-haiku | 0.1.2 | MIT OR Apache-2.0 | permissive |
| ico | 0.5.0 | MIT | permissive |
| icu_collections | 2.2.0 | Unicode-3.0 | permissive |
| icu_locale_core | 2.2.0 | Unicode-3.0 | permissive |
| icu_normalizer | 2.2.0 | Unicode-3.0 | permissive |
| icu_normalizer_data | 2.2.0 | Unicode-3.0 | permissive |
| icu_properties | 2.2.0 | Unicode-3.0 | permissive |
| icu_properties_data | 2.2.0 | Unicode-3.0 | permissive |
| icu_provider | 2.2.0 | Unicode-3.0 | permissive |
| id-arena | 2.3.0 | MIT/Apache-2.0 | permissive |
| ident_case | 1.0.1 | MIT/Apache-2.0 | permissive |
| idna | 1.1.0 | MIT OR Apache-2.0 | permissive |
| idna_adapter | 1.2.2 | Apache-2.0 OR MIT | permissive |
| image | 0.25.10 | MIT OR Apache-2.0 | permissive |
| image-webp | 0.2.4 | MIT OR Apache-2.0 | permissive |
| imgref | 1.12.2 | CC0-1.0 OR Apache-2.0 | permissive |
| indexmap | 1.9.3 | Apache-2.0 OR MIT | permissive |
| indexmap | 2.14.0 | Apache-2.0 OR MIT | permissive |
| infer | 0.19.0 | MIT | permissive |
| interpolate_name | 0.2.4 | MIT | permissive |
| ipnet | 2.12.0 | MIT OR Apache-2.0 | permissive |
| is-docker | 0.2.0 | MIT | permissive |
| is-wsl | 0.4.0 | MIT | permissive |
| itertools | 0.13.0 | MIT OR Apache-2.0 | permissive |
| itertools | 0.14.0 | MIT OR Apache-2.0 | permissive |
| itoa | 1.0.18 | MIT OR Apache-2.0 | permissive |
| javascriptcore-rs | 1.1.2 | MIT | permissive |
| javascriptcore-rs-sys | 1.1.1 | MIT | permissive |
| jni | 0.21.1 | MIT/Apache-2.0 | permissive |
| jni-sys | 0.3.1 | MIT OR Apache-2.0 | permissive |
| jni-sys | 0.4.1 | MIT OR Apache-2.0 | permissive |
| jni-sys-macros | 0.4.1 | MIT OR Apache-2.0 | permissive |
| jobserver | 0.1.35 | MIT OR Apache-2.0 | permissive |
| js-sys | 0.3.102 | MIT OR Apache-2.0 | permissive |
| json-patch | 3.0.1 | MIT/Apache-2.0 | permissive |
| jsonptr | 0.6.3 | MIT OR Apache-2.0 | permissive |
| keyboard-types | 0.7.0 | MIT OR Apache-2.0 | permissive |
| leb128fmt | 0.1.0 | MIT OR Apache-2.0 | permissive |
| lebe | 0.5.3 | BSD-3-Clause | permissive |
| libappindicator | 0.9.0 | Apache-2.0 OR MIT | permissive |
| libappindicator-sys | 0.9.0 | Apache-2.0 OR MIT | permissive |
| libc | 0.2.186 | MIT OR Apache-2.0 | permissive |
| libdbus-sys | 0.2.7 | Apache-2.0/MIT | permissive |
| libfuzzer-sys | 0.4.13 | (MIT OR Apache-2.0) AND NCSA | permissive |
| libloading | 0.7.4 | ISC | permissive |
| libloading | 0.8.9 | ISC | permissive |
| libm | 0.2.16 | MIT | permissive |
| libredox | 0.1.17 | MIT | permissive |
| linux-raw-sys | 0.12.1 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | permissive |
| litemap | 0.8.2 | Unicode-3.0 | permissive |
| lock_api | 0.4.14 | MIT OR Apache-2.0 | permissive |
| log | 0.4.32 | MIT OR Apache-2.0 | permissive |
| loop9 | 0.1.5 | MIT | permissive |
| lopdf | 0.34.0 | MIT | permissive |
| markup5ever | 0.38.0 | MIT OR Apache-2.0 | permissive |
| maybe-rayon | 0.1.1 | MIT | permissive |
| md-5 | 0.10.6 | MIT OR Apache-2.0 | permissive |
| memchr | 2.8.2 | Unlicense OR MIT | permissive |
| memoffset | 0.9.1 | MIT | permissive |
| mime | 0.3.17 | MIT OR Apache-2.0 | permissive |
| minimal-lexical | 0.2.1 | MIT/Apache-2.0 | permissive |
| miniz_oxide | 0.8.9 | MIT OR Zlib OR Apache-2.0 | permissive |
| mio | 1.2.1 | MIT | permissive |
| moxcms | 0.8.1 | BSD-3-Clause OR Apache-2.0 | permissive |
| muda | 0.19.2 | Apache-2.0 OR MIT | permissive |
| ndk | 0.9.0 | MIT OR Apache-2.0 | permissive |
| ndk-sys | 0.6.0+11769913 | MIT OR Apache-2.0 | permissive |
| new_debug_unreachable | 1.0.6 | MIT | permissive |
| no_std_io2 | 0.9.4 | Apache-2.0 OR MIT | permissive |
| nom | 7.1.3 | MIT | permissive |
| nom | 8.0.0 | MIT | permissive |
| noop_proc_macro | 0.3.0 | MIT | permissive |
| num_enum | 0.7.6 | BSD-3-Clause OR MIT OR Apache-2.0 | permissive |
| num_enum_derive | 0.7.6 | BSD-3-Clause OR MIT OR Apache-2.0 | permissive |
| num-bigint | 0.4.8 | MIT OR Apache-2.0 | permissive |
| num-complex | 0.4.6 | MIT OR Apache-2.0 | permissive |
| num-conv | 0.2.2 | MIT OR Apache-2.0 | permissive |
| num-derive | 0.4.2 | MIT OR Apache-2.0 | permissive |
| num-integer | 0.1.46 | MIT OR Apache-2.0 | permissive |
| num-rational | 0.4.2 | MIT OR Apache-2.0 | permissive |
| num-traits | 0.2.19 | MIT OR Apache-2.0 | permissive |
| objc2 | 0.6.4 | MIT | permissive |
| objc2-app-kit | 0.3.2 | Zlib OR Apache-2.0 OR MIT | permissive |
| objc2-cloud-kit | 0.3.2 | Zlib OR Apache-2.0 OR MIT | permissive |
| objc2-core-data | 0.3.2 | Zlib OR Apache-2.0 OR MIT | permissive |
| objc2-core-foundation | 0.3.2 | Zlib OR Apache-2.0 OR MIT | permissive |
| objc2-core-graphics | 0.3.2 | Zlib OR Apache-2.0 OR MIT | permissive |
| objc2-core-image | 0.3.2 | Zlib OR Apache-2.0 OR MIT | permissive |
| objc2-core-location | 0.3.2 | Zlib OR Apache-2.0 OR MIT | permissive |
| objc2-core-text | 0.3.2 | Zlib OR Apache-2.0 OR MIT | permissive |
| objc2-encode | 4.1.0 | MIT | permissive |
| objc2-exception-helper | 0.1.1 | Zlib OR Apache-2.0 OR MIT | permissive |
| objc2-foundation | 0.3.2 | MIT | permissive |
| objc2-io-surface | 0.3.2 | Zlib OR Apache-2.0 OR MIT | permissive |
| objc2-quartz-core | 0.3.2 | Zlib OR Apache-2.0 OR MIT | permissive |
| objc2-ui-kit | 0.3.2 | Zlib OR Apache-2.0 OR MIT | permissive |
| objc2-user-notifications | 0.3.2 | Zlib OR Apache-2.0 OR MIT | permissive |
| objc2-web-kit | 0.3.2 | Zlib OR Apache-2.0 OR MIT | permissive |
| offpdf | 0.5.0 | MIT (workspace package) | permissive |
| once_cell | 1.21.4 | MIT OR Apache-2.0 | permissive |
| open | 5.3.5 | MIT | permissive |
| option-ext | 0.2.0 | MPL-2.0 | weak-copyleft |
| ordered-stream | 0.2.0 | MIT OR Apache-2.0 | permissive |
| pango | 0.18.3 | MIT | permissive |
| pango-sys | 0.18.0 | MIT | permissive |
| parking | 2.2.1 | Apache-2.0 OR MIT | permissive |
| parking_lot | 0.12.5 | MIT OR Apache-2.0 | permissive |
| parking_lot_core | 0.9.12 | MIT OR Apache-2.0 | permissive |
| paste | 1.0.15 | MIT OR Apache-2.0 | permissive |
| pastey | 0.1.1 | MIT OR Apache-2.0 | permissive |
| pathdiff | 0.2.3 | MIT/Apache-2.0 | permissive |
| percent-encoding | 2.3.2 | MIT OR Apache-2.0 | permissive |
| phf | 0.13.1 | MIT | permissive |
| phf_codegen | 0.13.1 | MIT | permissive |
| phf_generator | 0.13.1 | MIT | permissive |
| phf_macros | 0.13.1 | MIT | permissive |
| phf_shared | 0.13.1 | MIT | permissive |
| pin-project-lite | 0.2.17 | Apache-2.0 OR MIT | permissive |
| piper | 0.2.5 | MIT OR Apache-2.0 | permissive |
| pkg-config | 0.3.33 | MIT OR Apache-2.0 | permissive |
| plist | 1.9.0 | MIT | permissive |
| png | 0.17.16 | MIT OR Apache-2.0 | permissive |
| png | 0.18.1 | MIT OR Apache-2.0 | permissive |
| polling | 3.11.0 | Apache-2.0 OR MIT | permissive |
| potential_utf | 0.1.5 | Unicode-3.0 | permissive |
| powerfmt | 0.2.0 | MIT OR Apache-2.0 | permissive |
| ppv-lite86 | 0.2.21 | MIT OR Apache-2.0 | permissive |
| precomputed-hash | 0.1.1 | MIT | permissive |
| prettyplease | 0.2.37 | MIT OR Apache-2.0 | permissive |
| proc-macro-crate | 1.3.1 | MIT OR Apache-2.0 | permissive |
| proc-macro-crate | 2.0.2 | MIT OR Apache-2.0 | permissive |
| proc-macro-crate | 3.5.0 | MIT OR Apache-2.0 | permissive |
| proc-macro-error | 1.0.4 | MIT OR Apache-2.0 | permissive |
| proc-macro-error-attr | 1.0.4 | MIT OR Apache-2.0 | permissive |
| proc-macro2 | 1.0.106 | MIT OR Apache-2.0 | permissive |
| profiling | 1.0.18 | MIT OR Apache-2.0 | permissive |
| profiling-procmacros | 1.0.18 | MIT OR Apache-2.0 | permissive |
| pulp | 0.22.3 | MIT | permissive |
| pulp-wasm-simd-flag | 0.1.1 | MIT | permissive |
| pxfm | 0.1.29 | BSD-3-Clause OR Apache-2.0 | permissive |
| qoi | 0.4.1 | MIT/Apache-2.0 | permissive |
| quick-error | 2.0.1 | MIT/Apache-2.0 | permissive |
| quick-xml | 0.39.4 | MIT | permissive |
| quote | 1.0.45 | MIT OR Apache-2.0 | permissive |
| r-efi | 5.3.0 | MIT OR Apache-2.0 OR LGPL-2.1-or-later | weak-copyleft |
| r-efi | 6.0.0 | MIT OR Apache-2.0 OR LGPL-2.1-or-later | weak-copyleft |
| rand | 0.9.5 | MIT OR Apache-2.0 | permissive |
| rand_chacha | 0.9.0 | MIT OR Apache-2.0 | permissive |
| rand_core | 0.9.5 | MIT OR Apache-2.0 | permissive |
| rangemap | 1.7.1 | MIT/Apache-2.0 | permissive |
| rav1e | 0.8.1 | BSD-2-Clause | permissive |
| ravif | 0.13.0 | BSD-3-Clause | permissive |
| raw-cpuid | 11.6.0 | MIT | permissive |
| raw-window-handle | 0.6.2 | MIT OR Apache-2.0 OR Zlib | permissive |
| rayon | 1.12.0 | MIT OR Apache-2.0 | permissive |
| rayon-core | 1.13.0 | MIT OR Apache-2.0 | permissive |
| reborrow | 0.5.5 | MIT | permissive |
| redox_syscall | 0.5.18 | MIT | permissive |
| redox_users | 0.5.2 | MIT | permissive |
| ref-cast | 1.0.25 | MIT OR Apache-2.0 | permissive |
| ref-cast-impl | 1.0.25 | MIT OR Apache-2.0 | permissive |
| regex | 1.12.4 | MIT OR Apache-2.0 | permissive |
| regex-automata | 0.4.14 | MIT OR Apache-2.0 | permissive |
| regex-syntax | 0.8.11 | MIT OR Apache-2.0 | permissive |
| reqwest | 0.13.4 | MIT OR Apache-2.0 | permissive |
| rfd | 0.16.0 | MIT | permissive |
| rgb | 0.8.53 | MIT | permissive |
| ring | 0.17.14 | Apache-2.0 AND ISC | permissive |
| rustc_version | 0.4.1 | MIT OR Apache-2.0 | permissive |
| rustc-hash | 2.1.2 | Apache-2.0 OR MIT | permissive |
| rustix | 1.1.4 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | permissive |
| rustls | 0.23.42 | Apache-2.0 OR ISC OR MIT | permissive |
| rustls-pki-types | 1.15.0 | MIT OR Apache-2.0 | permissive |
| rustls-webpki | 0.103.13 | ISC | permissive |
| rustversion | 1.0.22 | MIT OR Apache-2.0 | permissive |
| same-file | 1.0.6 | Unlicense/MIT | permissive |
| schemars | 0.8.22 | MIT | permissive |
| schemars | 0.9.0 | MIT | permissive |
| schemars | 1.2.1 | MIT | permissive |
| schemars_derive | 0.8.22 | MIT | permissive |
| scopeguard | 1.2.0 | MIT OR Apache-2.0 | permissive |
| selectors | 0.36.1 | MPL-2.0 | weak-copyleft |
| semver | 1.0.28 | MIT OR Apache-2.0 | permissive |
| serde | 1.0.228 | MIT OR Apache-2.0 | permissive |
| serde_core | 1.0.228 | MIT OR Apache-2.0 | permissive |
| serde_derive | 1.0.228 | MIT OR Apache-2.0 | permissive |
| serde_derive_internals | 0.29.1 | MIT OR Apache-2.0 | permissive |
| serde_json | 1.0.150 | MIT OR Apache-2.0 | permissive |
| serde_repr | 0.1.20 | MIT OR Apache-2.0 | permissive |
| serde_spanned | 0.6.9 | MIT OR Apache-2.0 | permissive |
| serde_spanned | 1.1.1 | MIT OR Apache-2.0 | permissive |
| serde_with | 3.21.0 | MIT OR Apache-2.0 | permissive |
| serde_with_macros | 3.21.0 | MIT OR Apache-2.0 | permissive |
| serde-untagged | 0.1.9 | MIT OR Apache-2.0 | permissive |
| serialize-to-javascript | 0.1.2 | MIT OR Apache-2.0 | permissive |
| serialize-to-javascript-impl | 0.1.2 | MIT OR Apache-2.0 | permissive |
| servo_arc | 0.4.3 | MIT OR Apache-2.0 | permissive |
| sha2 | 0.10.9 | MIT OR Apache-2.0 | permissive |
| shlex | 1.3.0 | MIT OR Apache-2.0 | permissive |
| shlex | 2.0.1 | MIT OR Apache-2.0 | permissive |
| signal-hook-registry | 1.4.8 | MIT OR Apache-2.0 | permissive |
| simd_helpers | 0.1.0 | MIT | permissive |
| simd-adler32 | 0.3.9 | MIT | permissive |
| siphasher | 1.0.3 | MIT/Apache-2.0 | permissive |
| slab | 0.4.12 | MIT | permissive |
| smallvec | 1.15.2 | MIT OR Apache-2.0 | permissive |
| socket2 | 0.6.4 | MIT OR Apache-2.0 | permissive |
| softbuffer | 0.4.8 | MIT OR Apache-2.0 | permissive |
| soup3 | 0.5.0 | MIT | permissive |
| soup3-sys | 0.5.0 | MIT | permissive |
| stable_deref_trait | 1.2.1 | MIT OR Apache-2.0 | permissive |
| string_cache | 0.9.0 | MIT OR Apache-2.0 | permissive |
| string_cache_codegen | 0.6.1 | MIT OR Apache-2.0 | permissive |
| strsim | 0.11.1 | MIT | permissive |
| subtle | 2.6.1 | BSD-3-Clause | permissive |
| swift-rs | 1.0.7 | MIT OR Apache-2.0 | permissive |
| syn | 1.0.109 | MIT OR Apache-2.0 | permissive |
| syn | 2.0.118 | MIT OR Apache-2.0 | permissive |
| sync_wrapper | 1.0.2 | Apache-2.0 | permissive |
| synstructure | 0.13.2 | MIT | permissive |
| system-deps | 6.2.2 | MIT OR Apache-2.0 | permissive |
| tao | 0.35.3 | Apache-2.0 | permissive |
| tao-macros | 0.1.3 | MIT OR Apache-2.0 | permissive |
| target-lexicon | 0.12.16 | Apache-2.0 WITH LLVM-exception | permissive |
| tauri | 2.11.2 | Apache-2.0 OR MIT | permissive |
| tauri-build | 2.6.2 | Apache-2.0 OR MIT | permissive |
| tauri-codegen | 2.6.2 | Apache-2.0 OR MIT | permissive |
| tauri-macros | 2.6.2 | Apache-2.0 OR MIT | permissive |
| tauri-plugin | 2.6.2 | Apache-2.0 OR MIT | permissive |
| tauri-plugin-dialog | 2.7.1 | Apache-2.0 OR MIT | permissive |
| tauri-plugin-fs | 2.5.1 | Apache-2.0 OR MIT | permissive |
| tauri-plugin-opener | 2.5.4 | Apache-2.0 OR MIT | permissive |
| tauri-plugin-single-instance | 2.4.4 | Apache-2.0 OR MIT | permissive |
| tauri-runtime | 2.11.2 | Apache-2.0 OR MIT | permissive |
| tauri-runtime-wry | 2.11.2 | Apache-2.0 OR MIT | permissive |
| tauri-utils | 2.9.2 | Apache-2.0 OR MIT | permissive |
| tauri-winres | 0.3.6 | MIT | permissive |
| tempfile | 3.27.0 | MIT OR Apache-2.0 | permissive |
| tendril | 0.5.0 | MIT OR Apache-2.0 | permissive |
| thiserror | 1.0.69 | MIT OR Apache-2.0 | permissive |
| thiserror | 2.0.18 | MIT OR Apache-2.0 | permissive |
| thiserror-impl | 1.0.69 | MIT OR Apache-2.0 | permissive |
| thiserror-impl | 2.0.18 | MIT OR Apache-2.0 | permissive |
| tiff | 0.11.3 | MIT | permissive |
| time | 0.3.49 | MIT OR Apache-2.0 | permissive |
| time-core | 0.1.9 | MIT OR Apache-2.0 | permissive |
| time-macros | 0.2.29 | MIT OR Apache-2.0 | permissive |
| tinystr | 0.8.3 | Unicode-3.0 | permissive |
| tinyvec | 1.11.0 | Zlib OR Apache-2.0 OR MIT | permissive |
| tinyvec_macros | 0.1.1 | MIT OR Apache-2.0 OR Zlib | permissive |
| tokio | 1.52.3 | MIT | permissive |
| tokio-util | 0.7.18 | MIT | permissive |
| toml | 0.8.2 | MIT OR Apache-2.0 | permissive |
| toml | 0.9.12+spec-1.1.0 | MIT OR Apache-2.0 | permissive |
| toml | 1.1.2+spec-1.1.0 | MIT OR Apache-2.0 | permissive |
| toml_datetime | 0.6.3 | MIT OR Apache-2.0 | permissive |
| toml_datetime | 0.7.5+spec-1.1.0 | MIT OR Apache-2.0 | permissive |
| toml_datetime | 1.1.1+spec-1.1.0 | MIT OR Apache-2.0 | permissive |
| toml_edit | 0.19.15 | MIT OR Apache-2.0 | permissive |
| toml_edit | 0.20.2 | MIT OR Apache-2.0 | permissive |
| toml_edit | 0.25.12+spec-1.1.0 | MIT OR Apache-2.0 | permissive |
| toml_parser | 1.1.2+spec-1.1.0 | MIT OR Apache-2.0 | permissive |
| toml_writer | 1.1.1+spec-1.1.0 | MIT OR Apache-2.0 | permissive |
| tower | 0.5.3 | MIT | permissive |
| tower-http | 0.6.11 | MIT | permissive |
| tower-layer | 0.3.3 | MIT | permissive |
| tower-service | 0.3.3 | MIT | permissive |
| tracing | 0.1.44 | MIT | permissive |
| tracing-attributes | 0.1.31 | MIT | permissive |
| tracing-core | 0.1.36 | MIT | permissive |
| tray-icon | 0.23.1 | MIT OR Apache-2.0 | permissive |
| try-lock | 0.2.5 | MIT | permissive |
| ttf-parser | 0.25.1 | MIT OR Apache-2.0 | permissive |
| typed-path | 0.12.3 | MIT OR Apache-2.0 | permissive |
| typeid | 1.0.3 | MIT OR Apache-2.0 | permissive |
| typenum | 1.20.1 | MIT OR Apache-2.0 | permissive |
| uds_windows | 1.2.1 | MIT | permissive |
| unic-char-property | 0.9.0 | MIT/Apache-2.0 | permissive |
| unic-char-range | 0.9.0 | MIT/Apache-2.0 | permissive |
| unic-common | 0.9.0 | MIT/Apache-2.0 | permissive |
| unic-ucd-ident | 0.9.0 | MIT/Apache-2.0 | permissive |
| unic-ucd-version | 0.9.0 | MIT/Apache-2.0 | permissive |
| unicode-ident | 1.0.24 | (MIT OR Apache-2.0) AND Unicode-3.0 | permissive |
| unicode-segmentation | 1.13.3 | MIT OR Apache-2.0 | permissive |
| unicode-xid | 0.2.6 | MIT OR Apache-2.0 | permissive |
| untrusted | 0.9.0 | ISC | permissive |
| ureq | 3.3.0 | MIT OR Apache-2.0 | permissive |
| ureq-proto | 0.6.0 | MIT OR Apache-2.0 | permissive |
| url | 2.5.8 | MIT OR Apache-2.0 | permissive |
| urlpattern | 0.3.0 | MIT | permissive |
| utf-8 | 0.7.6 | MIT OR Apache-2.0 | permissive |
| utf8_iter | 1.0.4 | Apache-2.0 OR MIT | permissive |
| utf8-zero | 0.8.1 | MIT OR Apache-2.0 | permissive |
| uuid | 1.23.3 | Apache-2.0 OR MIT | permissive |
| v_frame | 0.3.9 | BSD-2-Clause | permissive |
| version_check | 0.9.5 | MIT/Apache-2.0 | permissive |
| version-compare | 0.2.1 | MIT | permissive |
| vswhom | 0.1.0 | MIT | permissive |
| vswhom-sys | 0.1.3 | MIT | permissive |
| walkdir | 2.5.0 | Unlicense/MIT | permissive |
| want | 0.3.1 | MIT | permissive |
| wasi | 0.11.1+wasi-snapshot-preview1 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | permissive |
| wasip2 | 1.0.4+wasi-0.2.12 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | permissive |
| wasip3 | 0.4.0+wasi-0.3.0-rc-2026-01-06 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | permissive |
| wasm-bindgen | 0.2.125 | MIT OR Apache-2.0 | permissive |
| wasm-bindgen-futures | 0.4.75 | MIT OR Apache-2.0 | permissive |
| wasm-bindgen-macro | 0.2.125 | MIT OR Apache-2.0 | permissive |
| wasm-bindgen-macro-support | 0.2.125 | MIT OR Apache-2.0 | permissive |
| wasm-bindgen-shared | 0.2.125 | MIT OR Apache-2.0 | permissive |
| wasm-encoder | 0.244.0 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | permissive |
| wasm-metadata | 0.244.0 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | permissive |
| wasm-streams | 0.5.0 | MIT OR Apache-2.0 | permissive |
| wasmparser | 0.244.0 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | permissive |
| web_atoms | 0.2.4 | MIT OR Apache-2.0 | permissive |
| web-sys | 0.3.102 | MIT OR Apache-2.0 | permissive |
| webkit2gtk | 2.0.2 | MIT | permissive |
| webkit2gtk-sys | 2.0.2 | MIT | permissive |
| webpki-roots | 1.0.9 | CDLA-Permissive-2.0 | permissive |
| webview2-com | 0.38.2 | MIT | permissive |
| webview2-com-macros | 0.8.1 | MIT | permissive |
| webview2-com-sys | 0.38.2 | MIT | permissive |
| weezl | 0.1.12 | MIT OR Apache-2.0 | permissive |
| winapi | 0.3.9 | MIT/Apache-2.0 | permissive |
| winapi-i686-pc-windows-gnu | 0.4.0 | MIT/Apache-2.0 | permissive |
| winapi-util | 0.1.11 | Unlicense OR MIT | permissive |
| winapi-x86_64-pc-windows-gnu | 0.4.0 | MIT/Apache-2.0 | permissive |
| window-vibrancy | 0.6.0 | Apache-2.0 OR MIT | permissive |
| windows | 0.61.3 | MIT OR Apache-2.0 | permissive |
| windows_aarch64_gnullvm | 0.42.2 | MIT OR Apache-2.0 | permissive |
| windows_aarch64_gnullvm | 0.52.6 | MIT OR Apache-2.0 | permissive |
| windows_aarch64_gnullvm | 0.53.1 | MIT OR Apache-2.0 | permissive |
| windows_aarch64_msvc | 0.42.2 | MIT OR Apache-2.0 | permissive |
| windows_aarch64_msvc | 0.52.6 | MIT OR Apache-2.0 | permissive |
| windows_aarch64_msvc | 0.53.1 | MIT OR Apache-2.0 | permissive |
| windows_i686_gnu | 0.42.2 | MIT OR Apache-2.0 | permissive |
| windows_i686_gnu | 0.52.6 | MIT OR Apache-2.0 | permissive |
| windows_i686_gnu | 0.53.1 | MIT OR Apache-2.0 | permissive |
| windows_i686_gnullvm | 0.52.6 | MIT OR Apache-2.0 | permissive |
| windows_i686_gnullvm | 0.53.1 | MIT OR Apache-2.0 | permissive |
| windows_i686_msvc | 0.42.2 | MIT OR Apache-2.0 | permissive |
| windows_i686_msvc | 0.52.6 | MIT OR Apache-2.0 | permissive |
| windows_i686_msvc | 0.53.1 | MIT OR Apache-2.0 | permissive |
| windows_x86_64_gnu | 0.42.2 | MIT OR Apache-2.0 | permissive |
| windows_x86_64_gnu | 0.52.6 | MIT OR Apache-2.0 | permissive |
| windows_x86_64_gnu | 0.53.1 | MIT OR Apache-2.0 | permissive |
| windows_x86_64_gnullvm | 0.42.2 | MIT OR Apache-2.0 | permissive |
| windows_x86_64_gnullvm | 0.52.6 | MIT OR Apache-2.0 | permissive |
| windows_x86_64_gnullvm | 0.53.1 | MIT OR Apache-2.0 | permissive |
| windows_x86_64_msvc | 0.42.2 | MIT OR Apache-2.0 | permissive |
| windows_x86_64_msvc | 0.52.6 | MIT OR Apache-2.0 | permissive |
| windows_x86_64_msvc | 0.53.1 | MIT OR Apache-2.0 | permissive |
| windows-collections | 0.2.0 | MIT OR Apache-2.0 | permissive |
| windows-core | 0.61.2 | MIT OR Apache-2.0 | permissive |
| windows-core | 0.62.2 | MIT OR Apache-2.0 | permissive |
| windows-future | 0.2.1 | MIT OR Apache-2.0 | permissive |
| windows-implement | 0.60.2 | MIT OR Apache-2.0 | permissive |
| windows-interface | 0.59.3 | MIT OR Apache-2.0 | permissive |
| windows-link | 0.1.3 | MIT OR Apache-2.0 | permissive |
| windows-link | 0.2.1 | MIT OR Apache-2.0 | permissive |
| windows-numerics | 0.2.0 | MIT OR Apache-2.0 | permissive |
| windows-result | 0.3.4 | MIT OR Apache-2.0 | permissive |
| windows-result | 0.4.1 | MIT OR Apache-2.0 | permissive |
| windows-strings | 0.4.2 | MIT OR Apache-2.0 | permissive |
| windows-strings | 0.5.1 | MIT OR Apache-2.0 | permissive |
| windows-sys | 0.45.0 | MIT OR Apache-2.0 | permissive |
| windows-sys | 0.52.0 | MIT OR Apache-2.0 | permissive |
| windows-sys | 0.59.0 | MIT OR Apache-2.0 | permissive |
| windows-sys | 0.60.2 | MIT OR Apache-2.0 | permissive |
| windows-sys | 0.61.2 | MIT OR Apache-2.0 | permissive |
| windows-targets | 0.42.2 | MIT OR Apache-2.0 | permissive |
| windows-targets | 0.52.6 | MIT OR Apache-2.0 | permissive |
| windows-targets | 0.53.5 | MIT OR Apache-2.0 | permissive |
| windows-threading | 0.1.0 | MIT OR Apache-2.0 | permissive |
| windows-version | 0.1.7 | MIT OR Apache-2.0 | permissive |
| winnow | 0.5.40 | MIT | permissive |
| winnow | 0.7.15 | MIT | permissive |
| winnow | 1.0.3 | MIT | permissive |
| winreg | 0.55.0 | MIT | permissive |
| wit-bindgen | 0.51.0 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | permissive |
| wit-bindgen | 0.57.1 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | permissive |
| wit-bindgen-core | 0.51.0 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | permissive |
| wit-bindgen-rust | 0.51.0 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | permissive |
| wit-bindgen-rust-macro | 0.51.0 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | permissive |
| wit-component | 0.244.0 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | permissive |
| wit-parser | 0.244.0 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | permissive |
| writeable | 0.6.3 | Unicode-3.0 | permissive |
| wry | 0.55.1 | Apache-2.0 OR MIT | permissive |
| x11 | 2.21.0 | MIT | permissive |
| x11-dl | 2.21.0 | MIT | permissive |
| y4m | 0.8.0 | MIT | permissive |
| yoke | 0.8.3 | Unicode-3.0 | permissive |
| yoke-derive | 0.8.2 | Unicode-3.0 | permissive |
| zbus | 5.16.0 | MIT | permissive |
| zbus_macros | 5.16.0 | MIT | permissive |
| zbus_names | 4.3.2 | MIT | permissive |
| zerocopy | 0.8.52 | BSD-2-Clause OR Apache-2.0 OR MIT | permissive |
| zerocopy-derive | 0.8.52 | BSD-2-Clause OR Apache-2.0 OR MIT | permissive |
| zerofrom | 0.1.8 | Unicode-3.0 | permissive |
| zerofrom-derive | 0.1.7 | Unicode-3.0 | permissive |
| zeroize | 1.9.0 | Apache-2.0 OR MIT | permissive |
| zerotrie | 0.2.4 | Unicode-3.0 | permissive |
| zerovec | 0.11.6 | Unicode-3.0 | permissive |
| zerovec-derive | 0.11.3 | Unicode-3.0 | permissive |
| zip | 8.6.0 | MIT | permissive |
| zlib-rs | 0.6.6 | Zlib | permissive |
| zmij | 1.0.21 | MIT | permissive |
| zopfli | 0.8.3 | Apache-2.0 | permissive |
| zune-core | 0.5.1 | MIT OR Apache-2.0 OR Zlib | permissive |
| zune-inflate | 0.2.54 | MIT OR Apache-2.0 OR Zlib | permissive |
| zune-jpeg | 0.5.15 | MIT OR Apache-2.0 OR Zlib | permissive |
| zvariant | 5.12.0 | MIT | permissive |
| zvariant_derive | 5.12.0 | MIT | permissive |
| zvariant_utils | 3.4.0 | MIT | permissive |

Raw data: `docs/licenses/offpdf-rust-crates.json`
