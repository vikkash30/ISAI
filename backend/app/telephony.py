from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Optional
from .models import TelephonyAccount


@dataclass
class CallInitiationResult:
    provider: str
    direction: str
    virtual_number_used: str
    extension_used: str
    status: str
    recording_url: str


class TelephonyProvider(ABC):
    """Abstract telephony adapter for OK BOZ's single centralized account."""

    @abstractmethod
    def initiate_outbound_call(
        self, account: TelephonyAccount, extension: str, to_number: str
    ) -> CallInitiationResult:
        raise NotImplementedError

    @abstractmethod
    def route_inbound_call(
        self, account: TelephonyAccount, from_number: str, target_extension: str
    ) -> CallInitiationResult:
        raise NotImplementedError


class SimulatedTelephonyProvider(TelephonyProvider):
    """Default local simulator routing all branches through OK BOZ's 2 virtual numbers."""

    def initiate_outbound_call(
        self, account: TelephonyAccount, extension: str, to_number: str
    ) -> CallInitiationResult:
        return CallInitiationResult(
            provider="simulated",
            direction="outbound",
            virtual_number_used=account.outbound_virtual_number,
            extension_used=extension,
            status="Initiating",
            recording_url=f"/api/calls/simulated-audio?ext={extension}&dir=outbound",
        )

    def route_inbound_call(
        self, account: TelephonyAccount, from_number: str, target_extension: str
    ) -> CallInitiationResult:
        return CallInitiationResult(
            provider="simulated",
            direction="inbound",
            virtual_number_used=account.inbound_virtual_number,
            extension_used=target_extension,
            status="Ringing",
            recording_url=f"/api/calls/simulated-audio?ext={target_extension}&dir=inbound",
        )


class ExotelTelephonyProvider(TelephonyProvider):
    """Stubbed Exotel REST API & Webhook adapter for production carrier integration."""

    def initiate_outbound_call(
        self, account: TelephonyAccount, extension: str, to_number: str
    ) -> CallInitiationResult:
        # Production hook: POST https://api.exotel.com/v1/Accounts/{sid}/Calls/connect.json
        # with CallerId=account.outbound_virtual_number, From=extension, To=to_number
        raise NotImplementedError("Live Exotel integration is stubbed in MVP demo mode.")

    def route_inbound_call(
        self, account: TelephonyAccount, from_number: str, target_extension: str
    ) -> CallInitiationResult:
        # Production hook: Handle Exotel Passthru / Connect applet webhook on account.inbound_virtual_number
        raise NotImplementedError("Live Exotel webhook routing is stubbed in MVP demo mode.")


class PlivoTelephonyProvider(TelephonyProvider):
    """Stubbed Plivo REST API & XML Webhook adapter for production carrier integration."""

    def initiate_outbound_call(
        self, account: TelephonyAccount, extension: str, to_number: str
    ) -> CallInitiationResult:
        # Production hook: POST https://api.plivo.com/v1/Account/{auth_id}/Call/
        raise NotImplementedError("Live Plivo integration is stubbed in MVP demo mode.")

    def route_inbound_call(
        self, account: TelephonyAccount, from_number: str, target_extension: str
    ) -> CallInitiationResult:
        # Production hook: Return Plivo XML <Dial> to SIP/extension endpoint
        raise NotImplementedError("Live Plivo webhook routing is stubbed in MVP demo mode.")


def get_telephony_provider(provider_type: Optional[str] = "simulated") -> TelephonyProvider:
    if provider_type == "exotel":
        return ExotelTelephonyProvider()
    if provider_type == "plivo":
        return PlivoTelephonyProvider()
    return SimulatedTelephonyProvider()
