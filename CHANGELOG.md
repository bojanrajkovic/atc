# Changelog

## [0.8.0](https://github.com/bojanrajkovic/atc/compare/v0.7.0...v0.8.0) (2027-01-02)


### Features

* **menubar:** attach a signed app to each release ([#1129](https://github.com/bojanrajkovic/atc/issues/1129)) ([37c9c1f](https://github.com/bojanrajkovic/atc/commit/37c9c1f0d1faf958a9c0457f678c37e12e5cf2a5))


### Bug Fixes

* **deps:** update rust crate figment to v0.11.0 ([#1136](https://github.com/bojanrajkovic/atc/issues/1136)) ([9f35993](https://github.com/bojanrajkovic/atc/commit/9f359931824af6c50101cd7e5e0d57b51c58fd4d))
* **deps:** update rust crate reqwest to v0.13.6 ([#1142](https://github.com/bojanrajkovic/atc/issues/1142)) ([4c54b80](https://github.com/bojanrajkovic/atc/commit/4c54b80786053e0e92d5216d3e404709f5672059))
* **deps:** update rust crate thiserror to v2.0.25 ([#1137](https://github.com/bojanrajkovic/atc/issues/1137)) ([09f05d4](https://github.com/bojanrajkovic/atc/commit/09f05d48341b6bd60628e89cc286ffb18b138112))
* **deps:** update rust crate thiserror to v2.0.26 ([#1138](https://github.com/bojanrajkovic/atc/issues/1138)) ([1dba64d](https://github.com/bojanrajkovic/atc/commit/1dba64d6c5fde57c5a2da2e171569db9660b8154))
* **deps:** update rust crate thiserror to v2.0.27 ([#1139](https://github.com/bojanrajkovic/atc/issues/1139)) ([bd8fcd1](https://github.com/bojanrajkovic/atc/commit/bd8fcd11f4c93dfcf2d09924b08800353324ff2c))
* **deps:** update rust crate tokio to v1.55.1 ([#1135](https://github.com/bojanrajkovic/atc/issues/1135)) ([72161d8](https://github.com/bojanrajkovic/atc/commit/72161d8779f7863f439135b58f59cb78d410e763))

## [0.7.0](https://github.com/bojanrajkovic/atc/compare/v0.6.1...v0.7.0) (2026-12-29)


### Features

* **frontend:** list notices behind a button in the header ([#1120](https://github.com/bojanrajkovic/atc/issues/1120)) ([428f137](https://github.com/bojanrajkovic/atc/commit/428f1373296bb214e4ab22b84f1ca6ba4e2bca0e))
* **frontend:** rebuild the dashboard with React and shadcn ([#1116](https://github.com/bojanrajkovic/atc/issues/1116)) ([e547f19](https://github.com/bojanrajkovic/atc/commit/e547f19ebd6858ca7fa49e0ae3970b713ac3d249))
* **frontend:** show a run's jobs on a timeline in a dialog ([#1121](https://github.com/bojanrajkovic/atc/issues/1121)) ([a0deaed](https://github.com/bojanrajkovic/atc/commit/a0deaed4c7142a3d6062aee1dbc9c8cb0c4558d1))
* **frontend:** show a skeleton while the dashboard first loads ([#1126](https://github.com/bojanrajkovic/atc/issues/1126)) ([9d85750](https://github.com/bojanrajkovic/atc/commit/9d85750b4d3dd7e34e9732f0da7e85ac905fd3d2))
* **frontend:** show each job's status on run cards ([#1118](https://github.com/bojanrajkovic/atc/issues/1118)) ([691e622](https://github.com/bojanrajkovic/atc/commit/691e622bdeb572cf9ca43ff62365782c21156a51))
* **frontend:** show runner pools as cards above the board ([#1119](https://github.com/bojanrajkovic/atc/issues/1119)) ([3458034](https://github.com/bojanrajkovic/atc/commit/34580348d24ca29358845893ba976ea0ad0f2392))
* **helm:** add dashboard panels for GitHub login and the staleness sweep ([#1110](https://github.com/bojanrajkovic/atc/issues/1110)) ([0d81e9b](https://github.com/bojanrajkovic/atc/commit/0d81e9b2a37ad018725f1ad106b2ca8d7b7a951c))
* **menubar:** add macOS menu bar app ([#851](https://github.com/bojanrajkovic/atc/issues/851)) ([e57aa3b](https://github.com/bojanrajkovic/atc/commit/e57aa3b198ab9e51b88092040f7d838fc7ba2f71))
* **metrics:** count late webhook events separately from write failures ([#1113](https://github.com/bojanrajkovic/atc/issues/1113)) ([6121c05](https://github.com/bojanrajkovic/atc/commit/6121c05a19f213eb8c271d0259f6e090b19561d8))


### Bug Fixes

* **core:** accept GitHub's event order for jobs that need approval ([#1112](https://github.com/bojanrajkovic/atc/issues/1112)) ([eb0b335](https://github.com/bojanrajkovic/atc/commit/eb0b33550e2b1f73b064cb6ff3b17a1527b1bf8d))
* **deps:** update rust crate async-trait to v0.1.94 ([#1124](https://github.com/bojanrajkovic/atc/issues/1124)) ([b7657a2](https://github.com/bojanrajkovic/atc/commit/b7657a28623029801357c0204b193dce21cbd22e))
* **deps:** update rust crate async-trait to v0.1.95 ([#1127](https://github.com/bojanrajkovic/atc/issues/1127)) ([00631db](https://github.com/bojanrajkovic/atc/commit/00631dbfa8c7654e1bf8b0a9e47ebc00f449400e))
* **deps:** update rust crate chrono to v0.4.46 ([#1023](https://github.com/bojanrajkovic/atc/issues/1023)) ([eaae524](https://github.com/bojanrajkovic/atc/commit/eaae524efbdc3bcfadb392c90ca28b8d7c948f04))
* **deps:** update rust crate const-hex to v1.20.0 ([#946](https://github.com/bojanrajkovic/atc/issues/946)) ([4777c79](https://github.com/bojanrajkovic/atc/commit/4777c79de14a6d71dac8594c48118bd1d6cb0abf))
* **deps:** update rust crate getrandom to v0.4.4 ([#1006](https://github.com/bojanrajkovic/atc/issues/1006)) ([01b65dd](https://github.com/bojanrajkovic/atc/commit/01b65dd8090fa5482c186b9e37c29922478ccc92))
* **deps:** update rust crate http to v1.6.0 ([#979](https://github.com/bojanrajkovic/atc/issues/979)) ([800e818](https://github.com/bojanrajkovic/atc/commit/800e818b74e3ed5b44ec08d3e6c24bc580b7e794))
* **deps:** update rust crate notify-debouncer-full to v0.8.0 ([#917](https://github.com/bojanrajkovic/atc/issues/917)) ([83caa0d](https://github.com/bojanrajkovic/atc/commit/83caa0da7bbebd325205f9b14aa606273343e95c))
* **deps:** update rust crate rust-embed to v8.14.0 ([#857](https://github.com/bojanrajkovic/atc/issues/857)) ([9efbf3f](https://github.com/bojanrajkovic/atc/commit/9efbf3f47bfe97c50fe65ca3019def2d60526f09))
* **deps:** update rust crate serde to v1.0.230 ([#1017](https://github.com/bojanrajkovic/atc/issues/1017)) ([cb401ee](https://github.com/bojanrajkovic/atc/commit/cb401ee5d5282aa823510d23f3d8552448341fe6))
* **deps:** update rust crate serde_json to v1.0.157 [security] ([#994](https://github.com/bojanrajkovic/atc/issues/994)) ([1c3332d](https://github.com/bojanrajkovic/atc/commit/1c3332d7639f96611f09bb735dc95be577cec350))
* **deps:** update rust crate sha2 to v0.11.2 ([#943](https://github.com/bojanrajkovic/atc/issues/943)) ([52cafa6](https://github.com/bojanrajkovic/atc/commit/52cafa65c92a7acb4d31812cf26f9ba3a2adcf54))
* **deps:** update rust crate sha2 to v0.11.3 ([#966](https://github.com/bojanrajkovic/atc/issues/966)) ([dba58c9](https://github.com/bojanrajkovic/atc/commit/dba58c9eacfbb362d9038647d4f21e935908d9f4))
* **deps:** update rust crate sqlx to v0.9.1 ([#897](https://github.com/bojanrajkovic/atc/issues/897)) ([3b1a301](https://github.com/bojanrajkovic/atc/commit/3b1a3010eaaad6dee24db37e41b7a60409ff9c25))
* **deps:** update rust crate thiserror to v2.0.22 ([#1089](https://github.com/bojanrajkovic/atc/issues/1089)) ([7575b87](https://github.com/bojanrajkovic/atc/commit/7575b87579a60e3d096916910c183f8dc8112c94))
* **deps:** update rust crate thiserror to v2.0.23 ([#1091](https://github.com/bojanrajkovic/atc/issues/1091)) ([1ecbe59](https://github.com/bojanrajkovic/atc/commit/1ecbe5902d104310d7afffa0e59f6c74f3a1f1af))
* **deps:** update rust crate thiserror to v2.0.24 ([#1094](https://github.com/bojanrajkovic/atc/issues/1094)) ([b5caa52](https://github.com/bojanrajkovic/atc/commit/b5caa52f649e563ea940c45481d456514911dca3))
* **deps:** update rust crate tokio to v1.54.2 ([#1031](https://github.com/bojanrajkovic/atc/issues/1031)) ([d7e6cee](https://github.com/bojanrajkovic/atc/commit/d7e6ceee81c439e81aa8300e1e6940b34ba9e59e))
* **deps:** update rust crate tokio to v1.55.0 ([#1079](https://github.com/bojanrajkovic/atc/issues/1079)) ([91be891](https://github.com/bojanrajkovic/atc/commit/91be891d5d8182bf618b0ab0151ce737d440cea8))
* **deps:** update rust crate uuid to v1.29.2 ([#841](https://github.com/bojanrajkovic/atc/issues/841)) ([71dddf4](https://github.com/bojanrajkovic/atc/commit/71dddf4f15bde4d643a7b89add09b55d96963b21))
* **deps:** update rust crate uuid to v1.29.3 ([#890](https://github.com/bojanrajkovic/atc/issues/890)) ([8279380](https://github.com/bojanrajkovic/atc/commit/82793803d753d6781bb1c4637690f10fa010b5bd))
* **deps:** update rust crate uuid to v1.30.0 ([#1090](https://github.com/bojanrajkovic/atc/issues/1090)) ([e220355](https://github.com/bojanrajkovic/atc/commit/e22035576c7a14ba6337ef454208c92bc380462c))
* **deps:** update tokio-tracing monorepo ([#1052](https://github.com/bojanrajkovic/atc/issues/1052)) ([e3ce68f](https://github.com/bojanrajkovic/atc/commit/e3ce68fcd2bc5cb4c586211db64bdc46310342d7))
* **frontend:** stop board columns wrapping on tablets and foldables ([#1125](https://github.com/bojanrajkovic/atc/issues/1125)) ([114d515](https://github.com/bojanrajkovic/atc/commit/114d5150326ce628d2146bb27574031a71c9b346))
* **helm:** count the first late event in the dashboard panels ([a436567](https://github.com/bojanrajkovic/atc/commit/a436567129768e9be23bcbe456b2f0bcd54acb8d))
* **persist:** recover when the Postgres listener connection dies silently ([#1078](https://github.com/bojanrajkovic/atc/issues/1078)) ([1f65427](https://github.com/bojanrajkovic/atc/commit/1f6542773ba1a4806343a5994f2dda508ff7f80b))
* **store:** measure job staleness from the last accepted event ([#1111](https://github.com/bojanrajkovic/atc/issues/1111)) ([9cd6530](https://github.com/bojanrajkovic/atc/commit/9cd653041cd186a66edd42f4fc1ad098deadca65))

## [0.6.1](https://github.com/bojanrajkovic/atc/compare/v0.6.0...v0.6.1) (2026-11-10)


### Bug Fixes

* **github:** accept the pending step status on workflow_job webhooks ([#837](https://github.com/bojanrajkovic/atc/issues/837)) ([3a16e86](https://github.com/bojanrajkovic/atc/commit/3a16e865e316f078a787277e99d38aa6ef1c0582))

## [0.6.0](https://github.com/bojanrajkovic/atc/compare/v0.5.1...v0.6.0) (2026-11-10)


### Features

* **server:** flatten JSON logs, record the route template, log accepted events at debug ([#833](https://github.com/bojanrajkovic/atc/issues/833)) ([63ee1d7](https://github.com/bojanrajkovic/atc/commit/63ee1d72ff33380813cf3de5dae3ec25403ded76))


### Bug Fixes

* **deps:** update rust crate uuid to v1.29.1 ([#830](https://github.com/bojanrajkovic/atc/issues/830)) ([0eb7a81](https://github.com/bojanrajkovic/atc/commit/0eb7a81e21f7dd3ea27e9fdc8a9303487aed72b4))

## [0.5.1](https://github.com/bojanrajkovic/atc/compare/v0.5.0...v0.5.1) (2026-11-01)


### Bug Fixes

* **deps:** update rust crate base64 to v0.23.1 ([#624](https://github.com/bojanrajkovic/atc/issues/624)) ([4cc3473](https://github.com/bojanrajkovic/atc/commit/4cc34730b61a12da99da098e6e0cd15d7e39f274))
* **deps:** update rust crate const-hex to v1.19.3 ([#660](https://github.com/bojanrajkovic/atc/issues/660)) ([9c08864](https://github.com/bojanrajkovic/atc/commit/9c088646a8da2df81af42700ce9f2d495154053c))
* **deps:** update rust crate http to v1.5.0 ([#713](https://github.com/bojanrajkovic/atc/issues/713)) ([43442f3](https://github.com/bojanrajkovic/atc/commit/43442f3f7c09353c29e220f076f331161a2a4244))
* **deps:** update rust crate reqwest to v0.13.5 ([#661](https://github.com/bojanrajkovic/atc/issues/661)) ([2ca40cb](https://github.com/bojanrajkovic/atc/commit/2ca40cb113b0de383b7a6f325fa5ff6425481b07))
* **deps:** update rust crate rust-embed to v8.13.0 ([#714](https://github.com/bojanrajkovic/atc/issues/714)) ([a0ab1d2](https://github.com/bojanrajkovic/atc/commit/a0ab1d20b1851532f95ac12ed4bc5e567a0897d6))
* **deps:** update rust crate serde to v1.0.229 ([#599](https://github.com/bojanrajkovic/atc/issues/599)) ([f477130](https://github.com/bojanrajkovic/atc/commit/f4771309d1f587ee05ad99bd70aa6f5c56974d0b))
* **deps:** update rust crate serde_json to v1.0.151 ([#605](https://github.com/bojanrajkovic/atc/issues/605)) ([b1fa362](https://github.com/bojanrajkovic/atc/commit/b1fa3622747b11047488538ccb2fc1f5593951ab))
* **deps:** update rust crate serde_json to v1.0.154 ([#662](https://github.com/bojanrajkovic/atc/issues/662)) ([2f89537](https://github.com/bojanrajkovic/atc/commit/2f8953795ca5bfe7203ac4ed4afba2e3ade655af))
* **deps:** update rust crate sha2 to v0.11.1 ([#663](https://github.com/bojanrajkovic/atc/issues/663)) ([148bf4e](https://github.com/bojanrajkovic/atc/commit/148bf4ed726958654b1bc8a8b6c213ea9c863775))
* **deps:** update rust crate sqlx to v0.9.0 ([#279](https://github.com/bojanrajkovic/atc/issues/279)) ([5dd27e0](https://github.com/bojanrajkovic/atc/commit/5dd27e04162e159bbd5c619ee55cf22e06542df1))
* **deps:** update rust crate thiserror to v2.0.19 ([#601](https://github.com/bojanrajkovic/atc/issues/601)) ([9843ce2](https://github.com/bojanrajkovic/atc/commit/9843ce2e570a107e6c2a2230a2c11e5e7018dd51))
* **deps:** update rust crate thiserror to v2.0.21 ([#664](https://github.com/bojanrajkovic/atc/issues/664)) ([0cb3527](https://github.com/bojanrajkovic/atc/commit/0cb35272733771360e58af598d60d0024554be49))
* **deps:** update rust crate tokio to v1.53.1 ([#609](https://github.com/bojanrajkovic/atc/issues/609)) ([a06cbd3](https://github.com/bojanrajkovic/atc/commit/a06cbd31076a7df8de5c8dab8145824b6af933c1))
* **deps:** update rust crate tokio to v1.53.3 ([#675](https://github.com/bojanrajkovic/atc/issues/675)) ([61e7e75](https://github.com/bojanrajkovic/atc/commit/61e7e7540a71158f66baafb3041288ec2a15b012))
* **deps:** update rust crate tokio to v1.54.1 ([#736](https://github.com/bojanrajkovic/atc/issues/736)) ([18964ab](https://github.com/bojanrajkovic/atc/commit/18964ab84eb431afdc71f32491a55d1bf11688b3))
* **deps:** update rust crate tokio-util to v0.7.19 ([#615](https://github.com/bojanrajkovic/atc/issues/615)) ([d465785](https://github.com/bojanrajkovic/atc/commit/d46578579ecb5070223fdee9912f1415cb4551cc))
* **deps:** update rust crate tower-http to v0.7.1 ([#665](https://github.com/bojanrajkovic/atc/issues/665)) ([b4a6257](https://github.com/bojanrajkovic/atc/commit/b4a6257c44d9eef69ccce4aa6923cab1f2dc0c8e))
* **deps:** update rust crate uuid to v1.28.0 ([#715](https://github.com/bojanrajkovic/atc/issues/715)) ([61e08e3](https://github.com/bojanrajkovic/atc/commit/61e08e33c75421ff578d844caa2a6550b6da97e6))
* **deps:** update rust crate uuid to v1.29.0 ([#748](https://github.com/bojanrajkovic/atc/issues/748)) ([eff9882](https://github.com/bojanrajkovic/atc/commit/eff98822a29cd567c7c294ded8fd4658918e815e))
* **deps:** update tokio ecosystem ([#666](https://github.com/bojanrajkovic/atc/issues/666)) ([2009d7d](https://github.com/bojanrajkovic/atc/commit/2009d7d01e45ac2c17802511da768b5e94293fe5))
* **helm:** make the bundled dashboard's aggregations and lifecycle panels work ([#775](https://github.com/bojanrajkovic/atc/issues/775)) ([a1897db](https://github.com/bojanrajkovic/atc/commit/a1897db6b394e50927cc6c5bb0b0cf7b69a54d17))

## [0.5.0](https://github.com/bojanrajkovic/atc/compare/v0.4.1...v0.5.0) (2026-07-21)


### Features

* **server:** give webhook body reads their own span ([23b6824](https://github.com/bojanrajkovic/atc/commit/23b682419014e33eee723fded9f5103cd9112478))
* **server:** record trace_id/span_id on the blanket http.request span ([#592](https://github.com/bojanrajkovic/atc/issues/592)) ([eacd098](https://github.com/bojanrajkovic/atc/commit/eacd0985ce740e7524bf615d1922965ae99f7bf3))


### Bug Fixes

* **deps:** update axum-otel-metrics digest to 911fda3 ([#536](https://github.com/bojanrajkovic/atc/issues/536)) ([1eaa701](https://github.com/bojanrajkovic/atc/commit/1eaa701d17f14c4a97bb59303c023802480dfdb9))
* **deps:** update rust crate rust-embed to v8.12.0 ([#545](https://github.com/bojanrajkovic/atc/issues/545)) ([80726b4](https://github.com/bojanrajkovic/atc/commit/80726b4ae4e575b52977e49b13edf3457bfe2581))
* **deps:** update rust crate tokio to v1.52.4 ([#588](https://github.com/bojanrajkovic/atc/issues/588)) ([94ed92d](https://github.com/bojanrajkovic/atc/commit/94ed92d4e405ad0d701a8720ae4e1f7c51193dd3))
* **deps:** update rust crate tokio to v1.53.0 ([#595](https://github.com/bojanrajkovic/atc/issues/595)) ([c03b6ca](https://github.com/bojanrajkovic/atc/commit/c03b6ca10e4086b27e183ee4a37f46930efe1e51))
* **deps:** update rust crate uuid to v1.23.5 ([#568](https://github.com/bojanrajkovic/atc/issues/568)) ([3d8fa9a](https://github.com/bojanrajkovic/atc/commit/3d8fa9a47435985921f766f2db90f4444d7bbd5a))
* **deps:** update rust crate uuid to v1.24.0 ([#581](https://github.com/bojanrajkovic/atc/issues/581)) ([87b2b48](https://github.com/bojanrajkovic/atc/commit/87b2b4815f6493e74c81c8e4dee8844745bfac01))
* **renovate:** don't pin digests for mise's docker-datasourced deps ([#576](https://github.com/bojanrajkovic/atc/issues/576)) ([fe88007](https://github.com/bojanrajkovic/atc/commit/fe880076691498723bc08ac2ffe7fb79259968ff))

## [0.4.1](https://github.com/bojanrajkovic/atc/compare/v0.4.0...v0.4.1) (2026-07-08)


### Bug Fixes

* **server:** match lightweight git tags in VERGEN_GIT_DESCRIBE ([c4bb40b](https://github.com/bojanrajkovic/atc/commit/c4bb40b858e27bf9c3cbfab768eaae4732362394))

## [0.4.0](https://github.com/bojanrajkovic/atc/compare/v0.3.0...v0.4.0) (2026-07-07)


### Features

* **ci:** add per-crate Codecov components for backend coverage display ([78d98bd](https://github.com/bojanrajkovic/atc/commit/78d98bd14ee2357ac0ef3d83b7411c54c6fcabb5))
* **server:** trace HTTP requests, in both directions, through the OTel pipeline ([#521](https://github.com/bojanrajkovic/atc/issues/521)) ([df80636](https://github.com/bojanrajkovic/atc/commit/df80636a62c3e03790624d6c99a441ac5163bfd5))


### Bug Fixes

* **backend:** isolate the DB-outage test and cap pool acquire_timeout at 5s ([#517](https://github.com/bojanrajkovic/atc/issues/517)) ([f9fce38](https://github.com/bojanrajkovic/atc/commit/f9fce3805840a5170f02def17f2cd20e60dff4ba))
* **server:** stop pulling a full state snapshot to list known repo IDs ([#515](https://github.com/bojanrajkovic/atc/issues/515)) ([757f1ef](https://github.com/bojanrajkovic/atc/commit/757f1ef50749d549e58df82b790dc230b2146b07))
* **test:** reap stale per-test databases in reused PG containers ([#514](https://github.com/bojanrajkovic/atc/issues/514)) ([79a4a11](https://github.com/bojanrajkovic/atc/commit/79a4a11c789e0385fd717a71bab371789de19444))
* **tests:** drop over-asserting dedup-counter check from row-lock test ([#520](https://github.com/bojanrajkovic/atc/issues/520)) ([1b1613c](https://github.com/bojanrajkovic/atc/commit/1b1613cf4803969c3cfa81d6ecbef4ca4db2c491)), closes [#519](https://github.com/bojanrajkovic/atc/issues/519)


### Performance Improvements

* **release:** reuse binary-matrix artifact instead of recompiling container ([#512](https://github.com/bojanrajkovic/atc/issues/512)) ([0db9a59](https://github.com/bojanrajkovic/atc/commit/0db9a5962a14467540d440caa01ee482ad3519c3))

## [0.3.0](https://github.com/bojanrajkovic/atc/compare/v0.2.0...v0.3.0) (2026-07-06)


### Features

* **core,wire:** carry repo_id on WorkflowRun incl. placeholder runs ([#477](https://github.com/bojanrajkovic/atc/issues/477)) ([8cb5976](https://github.com/bojanrajkovic/atc/commit/8cb59760eeacb8b48e0a7b2f4736fc9f529f8f22)), closes [#450](https://github.com/bojanrajkovic/atc/issues/450)
* **frontend:** 401-aware connection states ([#494](https://github.com/bojanrajkovic/atc/issues/494)) ([706fd78](https://github.com/bojanrajkovic/atc/commit/706fd78706ebf61a111e5511afe2e3bacc3cae93)), closes [#462](https://github.com/bojanrajkovic/atc/issues/462)
* **frontend:** login screen, identity chrome, logout ([#495](https://github.com/bojanrajkovic/atc/issues/495)) ([ebb858d](https://github.com/bojanrajkovic/atc/commit/ebb858db6fa8f8f1d8f0d61129210dc5095ae038)), closes [#463](https://github.com/bojanrajkovic/atc/issues/463)
* **frontend:** popup-first staleness re-auth with redirect fallback ([#497](https://github.com/bojanrajkovic/atc/issues/497)) ([de5ecd7](https://github.com/bojanrajkovic/atc/commit/de5ecd7bd43b031409596ae3102c09153d8a391c)), closes [#464](https://github.com/bojanrajkovic/atc/issues/464)
* **github,core:** parse repository.id and carry repo_id on event envelopes ([#474](https://github.com/bojanrajkovic/atc/issues/474)) ([f870c9b](https://github.com/bojanrajkovic/atc/commit/f870c9b50abb8f6de1d00b5e63e79aa1f4e5398c)), closes [#449](https://github.com/bojanrajkovic/atc/issues/449)
* **helm:** auth.github values, secret ref, and template guards ([#484](https://github.com/bojanrajkovic/atc/issues/484)) ([87e6737](https://github.com/bojanrajkovic/atc/commit/87e6737f0e0859ae4ce0eda2062a1ed91d79158c)), closes [#466](https://github.com/bojanrajkovic/atc/issues/466)
* log ping / parse-failure / state-transition webhook events ([#372](https://github.com/bojanrajkovic/atc/issues/372)) ([f0d485d](https://github.com/bojanrajkovic/atc/commit/f0d485d82d8efdcb83413185c85719831b37723b))
* **observability:** auth flow spans and metrics ([#506](https://github.com/bojanrajkovic/atc/issues/506)) ([bd171d1](https://github.com/bojanrajkovic/atc/commit/bd171d16a8441fa76f63dbefef6748f03aab8ae5)), closes [#469](https://github.com/bojanrajkovic/atc/issues/469)
* **server:** add AuthContext extractor and 401 reason contract ([#485](https://github.com/bojanrajkovic/atc/issues/485)) ([41c6def](https://github.com/bojanrajkovic/atc/commit/41c6def2a4a840fb6f029e9a82ea4cc01c8f08a2)), closes [#458](https://github.com/bojanrajkovic/atc/issues/458)
* **server:** add GitHub OAuth login and callback endpoints ([#480](https://github.com/bojanrajkovic/atc/issues/480)) ([2a387f3](https://github.com/bojanrajkovic/atc/commit/2a387f3fb66c8c788c2e7387782e8dfc18c46ba9)), closes [#455](https://github.com/bojanrajkovic/atc/issues/455)
* **server:** add logout and whoami endpoints ([#481](https://github.com/bojanrajkovic/atc/issues/481)) ([327af7d](https://github.com/bojanrajkovic/atc/commit/327af7d6c39c0e9d70e3191db190290f80fe2dfe)), closes [#456](https://github.com/bojanrajkovic/atc/issues/456)
* **server:** add staleness sweep for stuck non-terminal runs/jobs ([#445](https://github.com/bojanrajkovic/atc/issues/445)) ([66f724c](https://github.com/bojanrajkovic/atc/commit/66f724cb33c0cbe1207aae9cc4537c4a6bb96b74))
* **server:** auth config section + boot validation ([#476](https://github.com/bojanrajkovic/atc/issues/476)) ([5c1349a](https://github.com/bojanrajkovic/atc/commit/5c1349a72f6f47326da66583e938bb66dc0be697)), closes [#453](https://github.com/bojanrajkovic/atc/issues/453)
* **server:** filter /v1/state by session repo set ([#490](https://github.com/bojanrajkovic/atc/issues/490)) ([20169f8](https://github.com/bojanrajkovic/atc/commit/20169f811e8dc195c978d53755e853f669ea4bc9)), closes [#459](https://github.com/bojanrajkovic/atc/issues/459)
* **server:** widen ADR-0014 repo visibility to public GitHub repos ([#504](https://github.com/bojanrajkovic/atc/issues/504)) ([1c2936c](https://github.com/bojanrajkovic/atc/commit/1c2936c290b7b00ff648e0bcbc8715f2fa6eab76))
* **store-pg:** persist repo_id on runs ([#479](https://github.com/bojanrajkovic/atc/issues/479)) ([806eb0d](https://github.com/bojanrajkovic/atc/commit/806eb0d7df075a5d889e1515ebf9229511b913fb)), closes [#451](https://github.com/bojanrajkovic/atc/issues/451)
* **store-pg:** session and auth-flow storage ([#478](https://github.com/bojanrajkovic/atc/issues/478)) ([90b1783](https://github.com/bojanrajkovic/atc/commit/90b1783942359baed354670fcb773aedb3e4d93f)), closes [#454](https://github.com/bojanrajkovic/atc/issues/454)


### Bug Fixes

* **auth:** drop broken Basic-auth from public-repo visibility check ([#509](https://github.com/bojanrajkovic/atc/issues/509)) ([32bd29b](https://github.com/bojanrajkovic/atc/commit/32bd29bc35424c9890dec8a820b9506b3686f693))
* **deps:** update rust crate chrono to v0.4.45 ([#348](https://github.com/bojanrajkovic/atc/issues/348)) ([3b197b0](https://github.com/bojanrajkovic/atc/commit/3b197b021cfdfffca518015447251d5ec350ceca))
* **deps:** update rust crate http to v1.4.2 ([#361](https://github.com/bojanrajkovic/atc/issues/361)) ([af24385](https://github.com/bojanrajkovic/atc/commit/af243856073f2457e33ca2bcaac1b3a893411488))
* **deps:** update rust crate uuid to v1.23.3 ([#376](https://github.com/bojanrajkovic/atc/issues/376)) ([26ca908](https://github.com/bojanrajkovic/atc/commit/26ca908292f1138bba71333c65ce1a6f5b9028b9))
* **deps:** update rust crate uuid to v1.23.4 ([#420](https://github.com/bojanrajkovic/atc/issues/420)) ([3abccf0](https://github.com/bojanrajkovic/atc/commit/3abccf09b492c1d1b4939424e720f3ecce4d8ab0))
* **deps:** update tower ecosystem to v0.7.0 ([#389](https://github.com/bojanrajkovic/atc/issues/389)) ([59f38d4](https://github.com/bojanrajkovic/atc/commit/59f38d42391fbb1725928b6f190017399f39deec))
* **docs:** correct coverage rule to include public-repo visibility widening ([#508](https://github.com/bojanrajkovic/atc/issues/508)) ([917374d](https://github.com/bojanrajkovic/atc/commit/917374d94674221e51241bf6ec8d39ca7c1aa0be))
* **frontend:** auto-attempt popup re-auth for auth_required, never disable the login link ([#499](https://github.com/bojanrajkovic/atc/issues/499)) ([891b401](https://github.com/bojanrajkovic/atc/commit/891b401e5d65ee7cf5cece65b5d1aaed68358aa2)), closes [#498](https://github.com/bojanrajkovic/atc/issues/498)
* **helm:** permit Helm-injected global values in root schema ([#511](https://github.com/bojanrajkovic/atc/issues/511)) ([8876267](https://github.com/bojanrajkovic/atc/commit/887626759e73b829d287a00e243077a75d1b99ec)), closes [#342](https://github.com/bojanrajkovic/atc/issues/342)
* **observability:** rename error tracing field to error.message ([#442](https://github.com/bojanrajkovic/atc/issues/442)) ([9b1cdb0](https://github.com/bojanrajkovic/atc/commit/9b1cdb051b4d45226ec687a30e463416a8a47765))
* **server:** send a User-Agent header on GitHub API requests ([#483](https://github.com/bojanrajkovic/atc/issues/483)) ([add81d9](https://github.com/bojanrajkovic/atc/commit/add81d9cf8f6fc078085fe1b6c7d74c98a14035d))
* **store:** thread repo_id through staleness-sweep completion envelopes ([#493](https://github.com/bojanrajkovic/atc/issues/493)) ([b84628d](https://github.com/bojanrajkovic/atc/commit/b84628d865882836b3b69de528040d4aeda262dc))

## [0.2.0](https://github.com/bojanrajkovic/atc/compare/v0.1.0...v0.2.0) (2026-06-04)

First feature release of ATC — a real-time GitHub Actions dashboard with a Rust/Axum backend and a Svelte 5 frontend.

### Features

#### Ingestion & server

- GitHub webhook ingestion with HMAC-SHA256 verification, WebSocket event streaming, and a REST state snapshot ([#20](https://github.com/bojanrajkovic/atc/issues/20), [#21](https://github.com/bojanrajkovic/atc/issues/21))
- Core domain model and state machine for workflow runs, jobs, and steps ([#18](https://github.com/bojanrajkovic/atc/issues/18))
- Attempt-aware run and job state for GitHub re-runs ([#303](https://github.com/bojanrajkovic/atc/issues/303))
- Protocol version handshake and `GoingAway` close envelope ([#227](https://github.com/bojanrajkovic/atc/issues/227))
- Cooperative graceful shutdown with background-task supervision ([#81](https://github.com/bojanrajkovic/atc/issues/81))

#### Persistence (PostgreSQL)

- Persist workflow run and job state to PostgreSQL — connection pool, schema migrations, and a `readyz` probe ([#48](https://github.com/bojanrajkovic/atc/issues/48), [#49](https://github.com/bojanrajkovic/atc/issues/49))
- Transactional outbox with LISTEN/NOTIFY drain, cutting `/v1/state` and `/v1/ws` over to the PG-backed read path ([#51](https://github.com/bojanrajkovic/atc/issues/51), [#52](https://github.com/bojanrajkovic/atc/issues/52), [#54](https://github.com/bojanrajkovic/atc/issues/54))
- Outbox retention sweep with heartbeat and metrics ([#67](https://github.com/bojanrajkovic/atc/issues/67), [#192](https://github.com/bojanrajkovic/atc/issues/192))
- Split persistence into focused crates — `atc-wire`, `atc-persist`, `atc-store-pg`, `atc-store-mem` ([#198](https://github.com/bojanrajkovic/atc/issues/198), [#199](https://github.com/bojanrajkovic/atc/issues/199), [#200](https://github.com/bojanrajkovic/atc/issues/200))

#### Runner pools & configuration

- Configurable runner-pool capacity per label set, including unbounded (`capacity: null`) ([#177](https://github.com/bojanrajkovic/atc/issues/177), [#206](https://github.com/bojanrajkovic/atc/issues/206))
- Hot-reload `runner_pools` configuration without a restart ([#172](https://github.com/bojanrajkovic/atc/issues/172), [#205](https://github.com/bojanrajkovic/atc/issues/205))
- Live runner-pool stats broadcast with disambiguated runner-bar labels ([#34](https://github.com/bojanrajkovic/atc/issues/34))

#### Observability

- OpenTelemetry instrumentation — distributed tracing and metrics — plus a broader observability pass ([#91](https://github.com/bojanrajkovic/atc/issues/91), [#245](https://github.com/bojanrajkovic/atc/issues/245))

#### Frontend

- Frontend foundation: type generation, design system, stores, WebSocket client, and E2E tests ([#22](https://github.com/bojanrajkovic/atc/issues/22))
- App shell, kanban board, and settings popover ([#23](https://github.com/bojanrajkovic/atc/issues/23), [#25](https://github.com/bojanrajkovic/atc/issues/25))
- Command palette (Cmd+K), detail panel, hover-peek, and pool filter ([#41](https://github.com/bojanrajkovic/atc/issues/41))
- Roving-tabindex keyboard navigation, responsive layout, and ARIA live regions ([#43](https://github.com/bojanrajkovic/atc/issues/43), [#45](https://github.com/bojanrajkovic/atc/issues/45))
- Run cards with state-aware duration, status tokens, and density modes ([#30](https://github.com/bojanrajkovic/atc/issues/30))
- Display TTL for completed runs and jobs ([#256](https://github.com/bojanrajkovic/atc/issues/256))
- URL-based deep linking for the selected run ([#241](https://github.com/bojanrajkovic/atc/issues/241))
- Surface config-reload errors via an admin alert banner ([#230](https://github.com/bojanrajkovic/atc/issues/230))

#### Deployment (Helm)

- Helm chart with metrics and release publishing ([#14](https://github.com/bojanrajkovic/atc/issues/14))
- Multi-replica gated on PostgreSQL (sqlite/persistence removed), with pod anti-affinity, PodDisruptionBudget, HorizontalPodAutoscaler, and NetworkPolicy ([#7](https://github.com/bojanrajkovic/atc/issues/7), [#57](https://github.com/bojanrajkovic/atc/issues/57), [#86](https://github.com/bojanrajkovic/atc/issues/86), [#87](https://github.com/bojanrajkovic/atc/issues/87), [#88](https://github.com/bojanrajkovic/atc/issues/88), [#89](https://github.com/bojanrajkovic/atc/issues/89))
- Graceful-shutdown deploy surface — preStop hook and readiness-probe coordination ([#85](https://github.com/bojanrajkovic/atc/issues/85))
- Bundled Grafana dashboard via sidecar with operator discovery ([#224](https://github.com/bojanrajkovic/atc/issues/224))
- Restructure `existingSecret` into per-credential blocks ([#242](https://github.com/bojanrajkovic/atc/issues/242))
- Publish chart via chart-releaser to GitHub Pages ([#92](https://github.com/bojanrajkovic/atc/issues/92))

### Bug Fixes

- **state-machine:** allow Queued → Completed job transition for the GitHub cancellation path ([#144](https://github.com/bojanrajkovic/atc/issues/144))
- **runner-pools:** exclude orphaned Queued jobs from completed runs in pool stats ([cb2e962](https://github.com/bojanrajkovic/atc/commit/cb2e962c794ee4a1e81702faae6fd15583df0bf0))
- **server:** support HTTPS OTLP endpoints and honor spec path semantics ([#93](https://github.com/bojanrajkovic/atc/issues/93))
- **metrics:** source `atc_build_info` version from `VERGEN_GIT_DESCRIBE` ([96abae4](https://github.com/bojanrajkovic/atc/commit/96abae495b90cfa35494428034f2d49b37fa135c))
- **frontend:** swap Toggle for Switch in the settings popover ([#72](https://github.com/bojanrajkovic/atc/issues/72))

### Performance Improvements

- **frontend:** migrate run-store Maps to `SvelteMap` for per-key reactivity ([#26](https://github.com/bojanrajkovic/atc/issues/26), [#33](https://github.com/bojanrajkovic/atc/issues/33))
- **frontend:** pace WebSocket batch injection across animation-frame boundaries ([#46](https://github.com/bojanrajkovic/atc/issues/46), [#204](https://github.com/bojanrajkovic/atc/issues/204))
- **atc-server:** consolidate integration tests into a single binary ([#83](https://github.com/bojanrajkovic/atc/issues/83))

_Routine dependency bumps (Renovate) are omitted from this curated changelog; see the git history for the full list._
