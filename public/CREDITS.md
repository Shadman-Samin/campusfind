# CampusFind asset credits

The interface has no runtime requests to font, image, icon or script services.

## Typefaces

All fonts are self-hosted WOFF2 files. Their original SIL Open Font License 1.1 notices are included in `public/fonts/`.

| Typeface | Use | License file |
| --- | --- | --- |
| Bricolage Grotesque | Expressive headings and brand | `fonts/bricolagegrotesque-OFL.txt` |
| Instrument Sans | Body copy, forms and navigation | `fonts/instrumentsans-OFL.txt` |
| Noto Sans Bengali | Bengali text | `fonts/notosansbengali-OFL.txt` |
| JetBrains Mono | Pickup codes only | `fonts/jetbrainsmono-OFL.txt` |

## Icons and illustrations

The `public/js/art.js` SVG sprite and thirteen everyday-object illustrations are original CampusFind artwork, created for this project in December 2026. They use simple outline geometry and the same theme tokens as the interface. They are made available under the MIT License below. No icon font or stock illustration library is loaded.

Copyright (c) 2026 CampusFind contributors

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the “Software”), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Venue renderer and photographs

The local Three.js venue renderer is MIT licensed; its license is retained at `vendor/THREE-LICENSE.txt`. It loads when a visitor opens a place's 3D explorer.

## Place directory images

These images appear as locally bundled thumbnails in the place directory. Both are resized derivatives; the mall photo is cropped with CSS to fit its frame. No endorsement is implied.

| Bundled file | Place | Source | Creator | License | Changes |
| --- | --- | --- | --- | --- | --- |
| `places/bashundhara.jpg` | Bashundhara City | [Panthapath](https://commons.wikimedia.org/wiki/File:Panthapath.jpg) | Ahnaf Saber | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | Resized; cropped to the directory thumbnail. |
| `places/hospital.jpg` | Dhaka Medical College Hospital | [DMC1.jpg](https://commons.wikimedia.org/wiki/File:DMC1.jpg) | Jashem Farhan | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | Resized. |

User photographs belong to their respective uploaders. Bundled demonstration images are original CampusFind object illustrations dedicated to the public domain under CC0, with no attribution required. Their generator and release record are documented in `src/db/photos/ATTRIBUTION.md`; the source record for photographs in older demo copies is preserved in `src/db/photos/LEGACY-PHOTOS.md`. Category illustrations are used when no public photo is attached; an absent photo is never represented by an empty colour block.

# CampusFind demo photographs

These are reference photographs of objects, not photographs of a claimant's belongings. The demo locations, owners and histories are fictional. The ID reference is an **unissued** badge with a blank name field, not a redacted personal ID. No student upload is used.

The source links below are attribution and license evidence, not runtime dependencies. All bundled files are locally framed, metadata-stripped JPEG derivatives. The small credit on each image travels with it when displayed separately. The application re-encodes the images with Sharp and additionally blurs the public variant of each ID report. Retain these credits when redistributing the photos or a demo database. Each adapted photo is distributed under the license in its row; the share-alike licenses apply to those photographs, not the application code. No endorsement is implied.

| Bundled file | Reports | Original photograph / source | Creator or required credit | License | Additional modifications |
| --- | --- | --- | --- | --- | --- |
| `blank-badge.jpg` | CF-1042, CF-DEMO-ID-L/F | [Attendee card and lanyard, PHP Camp 2024](https://wordpress.org/photos/photo/1926710db3/) | Makarand Mane | [CC0 1.0][cc0] | Framed the unused stock and blue lanyards; no names, numbers or portraits on the badges. |
| `airpods-case.jpg` | CF-1041, CF-1043 | [Airpods Pro in a Case](https://commons.wikimedia.org/wiki/File:Airpods_Pro_in_a_Case.jpg) | Harjotbhui | [CC BY-SA 4.0][sa4] | Open black outer sleeve; softened the small manufacturer markings inside the lid. |
| `wallet-front.jpg` | CF-1040, CF-DEMO-WALLET-F | [Wallet, leather (AM 2015.34.68-2)](https://commons.wikimedia.org/?curid=64741040) | Auckland Museum | [CC BY 4.0][by4] | Closed front of the museum's snap wallet; no contents shown. |
| `wallet-back.jpg` | CF-1044, CF-DEMO-WALLET-L | [Wallet, leather (AM 2015.34.68-4)](https://commons.wikimedia.org/?curid=83271371) | Auckland Museum | [CC BY 4.0][by4] | Reverse of the same closed wallet. |
| `casio-f91w.jpg` | CF-1039 | [Casio F-91W 5051](https://commons.wikimedia.org/wiki/File:Casio_F-91W_5051.jpg) | Ashley Pomeroy | [CC BY-SA 3.0][sa3] | Detail of the face and black resin strap. |
| `bike-key.jpg` | CF-1038 | [Bike's key with the keyring on a laptop keyboard](https://wordpress.org/photos/photo/90165c34ab/) | binitagothe | [CC0 1.0][cc0] | Blue tint on the photographed round metal tag; softened blade, key-head marking and tag motif. |
| `anker-powercore.jpg` | CF-1037 | [Anker power bank lit](https://commons.wikimedia.org/wiki/File:Anker_power_bank_lit.jpg) | Saucy | [CC BY 4.0][by4] | PowerCore 10000 with its indicator lights on; no cable pictured. |
| `keys-on-stone.jpg` | CF-DEMO-KEYS-L | [Blue key lanyard 01](https://commons.wikimedia.org/wiki/File:Blue_key_lanyard_01.jpg) | Waldyrious | [CC BY-SA 4.0][sa4] | Woven loop color shifted from blue to green; softened key details. |
| `keys-on-ring.jpg` | CF-DEMO-KEYS-F | [Blue key lanyard 04](https://commons.wikimedia.org/wiki/File:Blue_key_lanyard_04.jpg) | Waldyrious | [CC BY-SA 4.0][sa4] | Another view of the same two keys; rotated, same green loop treatment, key details softened. |
| `earbuds-and-case.jpg` | CF-DEMO-EARBUDS-L | [Technics-EAH-AZ60M2 16](https://commons.wikimedia.org/wiki/File:Technics-EAH-AZ60M2_16.jpg) | RuinDig/Yuki Uchida | [CC BY 4.0][by4] | Both black earbuds and charging case. |
| `earbuds-case.jpg` | CF-DEMO-EARBUDS-F | [Technics-EAH-AZ60M2 09](https://commons.wikimedia.org/wiki/File:Technics-EAH-AZ60M2_09.jpg) | RuinDig/Yuki Uchida | [CC BY 4.0][by4] | Closed case of the same earbuds. |
| `backpack.jpg` | CF-DEMO-BACKPACK-L/F | [Kanken (original title: Kånken)](https://commons.wikimedia.org/?curid=55156666) | Djupsjo | [CC BY-SA 4.0][sa4] | Front view of a sage-green daypack with twin handles and embroidered zip pocket. |
| `travel-wallet.jpg` | CF-DEMO-NYLON-WALLET | [Breast wallet](https://commons.wikimedia.org/wiki/File:Breast_wallet.JPG) | KVDP | [Public domain, released by creator](https://commons.wikimedia.org/wiki/Template:PD-user-en) | Grey zippered travel wallet and cord; framed on the fabric and closure. |
| `light-powerbank.jpg` | CF-DEMO-POWERBANK | [Powerbank Xiaomi, 1](https://commons.wikimedia.org/?curid=84739716) | Cybularny | [CC0 1.0][cc0] | Cream power bank with its two USB ports visible. |
| `house-key.jpg` | CF-DEMO-HOUSE-KEY | [Plastic head key blanks](https://commons.wikimedia.org/wiki/File:Plastic_head_key_blanks.jpg) | Schumi4ever | [CC BY-SA 3.0][sa3] | Isolated one photographed, uncut silver key on a clear area of the original surface; cap color shifted from orange to red. |

[cc0]: https://creativecommons.org/publicdomain/zero/1.0/
[by4]: https://creativecommons.org/licenses/by/4.0/
[sa3]: https://creativecommons.org/licenses/by-sa/3.0/
[sa4]: https://creativecommons.org/licenses/by-sa/4.0/

