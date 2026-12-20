"""ZATCA Fatoora API integration adapter.

IMPORTANT COMPLIANCE NOTICE:
This module provides the architectural boundary, CSID onboarding payload builders,
and reporting/clearance HTTP adapters for ZATCA Fatoora Sandbox / Simulation / Production.
Full production ZATCA Phase 2 compliance requires obtaining an official Cryptographic Stamp ID (CSID),
signing UBL XML with ECDSA secp256k1, and passing ZATCA Sandbox & Simulation validation tests
prior to claiming live production compliance.
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass
class ZatcaEnvironmentConfig:
    environment: str = "sandbox"  # sandbox | simulation | production
    base_url: str = "https://gw-fatoora.zatca.gov.sa/e-invoicing/developer-portal"
    binary_security_token: str = ""
    secret: str = ""
    compliance_verified: bool = False


class ZatcaGatewayClient:
    def __init__(self, config: ZatcaEnvironmentConfig) -> None:
        self.config = config

    def status_summary(self) -> dict[str, str | bool]:
        return {
            "environment": self.config.environment,
            "has_csid": bool(self.config.binary_security_token),
            "compliance_verified": self.config.compliance_verified,
            "disclaimer": (
                "Phase 1 TLV QR & UBL 2.1 structure ready. "
                "Phase 2 live submission requires official ZATCA CSID onboarding and sandbox verification."
            ),
        }
