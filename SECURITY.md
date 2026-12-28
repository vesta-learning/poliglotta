# Security Policy

Poliglotta takes the security and privacy of learners, educators, and open datasets seriously.

## Supported Versions

Only the latest deployed versions of `poliglotta.org` and `staff.poliglotta.org` (tracking the `main` branch) receive security updates.

## Scope

In scope:
- `https://poliglotta.org` (static courses, downloads, account & staff UI)
- `https://staff.poliglotta.org` (Cloudflare Worker API & D1 backend)
- Build/export scripts and open dataset parsers in this repository

Out of scope:
- Third-party external listening resources linked from course directories
- Self-hosted forks or modified deployments

## Reporting a Vulnerability

Please report security issues **privately** via GitHub Security Advisories:

https://github.com/vesta-learning/poliglotta/security/advisories/new

Do **not** open public GitHub issues for suspected security vulnerabilities. Include reproduction steps, affected URL or file path, and potential impact. We aim to acknowledge reports within 72 hours and publish coordinated fixes once validated.

## Safe Harbor

Good-faith security research that avoids service disruption, privacy violations, or destructive testing on production data is welcomed. Please respect rate limits and test against a local instance (`./0_start.sh`) whenever possible.
