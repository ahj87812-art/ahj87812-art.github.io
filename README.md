# 안심 가림

서버 전송 없는 개인정보 마스킹 · EXIF 삭제 · 이미지 변환 도구 (한국어, 100% 브라우저 로컬 처리)

- 사이트: https://ahj87812-art.github.io/
- 모든 처리는 방문자의 브라우저 안에서만 이루어지며, 이미지를 받는 서버가 없습니다.
- 이 저장소는 루트 도메인(`https://ahj87812-art.github.io/`) 배포본이며, `/ansim-garim/` 하위 경로용 배포본은 [ahj87812-art/ansim-garim](https://github.com/ahj87812-art/ansim-garim)에 있습니다.

## 페이지

| 파일 | 내용 |
| --- | --- |
| `index.html` | 메인 도구 — 개인정보 마스킹(블랙/모자이크), EXIF 삭제, JPG·PNG·WebP 변환·압축, 사용 안내, FAQ |
| `codegen.html` | 보안코드·비밀번호 생성기 — 리만 제타 영점 시드 × Web Crypto (crypto.getRandomValues) |
| `wage-calculator.html` | 2027년 최저시급·주휴수당·실수령액 계산기 — 10,700원 기준, 4대보험·소득세·3.3% 비교 |
| `pdf-tools.html` | PDF 합치기·페이지 추출/삭제·용량 줄이기 (pdf-lib + pdf.js, 브라우저 로컬 처리) |
| `image-converter.html` | 이미지 용량 줄이기·JPG/PNG/WebP 일괄 변환기 (Canvas + JSZip, EXIF 자동 제거) |
| `about.html` | 사이트 소개 — 서버 없는 도구를 만든 이유, 로컬 처리 원리, 한계 |
| `privacy.html` | 개인정보처리방침 — 전송·저장 없음, 쿠키, Google AdSense 광고 정책 |
| `contact.html` | 문의 및 오류 제보 — GitHub Issues 안내 |
| `404.html` | 404 안내 |
| `assets/site.css` | 공통 스타일 |
| `assets/vendor/` | 브라우저 로컬 처리용 라이브러리 (pdf-lib, pdf.js, JSZip) |
| `robots.txt`, `sitemap.xml` | 검색엔진용 |
| `ads.txt` | Google AdSense 게시자 인증 (`pub-8322791452555511`) |

## 광고(Google AdSense) 넣는 곳

1. 각 페이지 `<head>`의 주석 처리된 AdSense 스크립트에서 `ca-pub-XXXXXXXXXXXXXXXX`를 실제 게시자 ID로 교체하고 주석을 풉니다.
2. `.ad-slot` 컨테이너 안의 주석 처리된 `<ins class="adsbygoogle" …>` 블록도 ID를 채워 주석을 풉니다. 컨테이너는 최소 높이(`min-height: 110px`)를 미리 잡아 두어 광고가 늦게 로드되어도 레이아웃이 밀리지 않습니다(CLS 방지).
3. AdSense는 별도로 `ads.txt`(게시자 ID 포함)를 요구할 수 있습니다. 게시자 ID가 나온 뒤 저장소 루트에 추가하세요.

## 배포

GitHub Pages — `main` 브랜치 루트(`/`)에서 정적으로 제공됩니다. 빌드 단계나 백엔드는 없습니다.

## 라이선스

개인 프로젝트입니다. 사용·수정에 관한 문의는 [Issues](https://github.com/ahj87812-art/ansim-garim/issues)로 주세요.
