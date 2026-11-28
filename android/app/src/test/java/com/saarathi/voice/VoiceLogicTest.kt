package com.saarathi.voice

import com.saarathi.voice.Commands.Intent.ACCEPT
import com.saarathi.voice.Commands.Intent.REJECT
import com.saarathi.voice.Commands.Intent.REPEAT
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class VoiceLogicTest {
    private val offer = listOf(ACCEPT, REJECT, REPEAT)

    @Test fun exceptMeansAccept() = assertEquals(ACCEPT, Commands.match(listOf("except"), offer).intent)
    @Test fun acceptuIsFuzzyAccept() = assertEquals(ACCEPT, Commands.match(listOf("acceptu"), offer).intent)
    @Test fun kannadaBeda() = assertEquals(REJECT, Commands.match(listOf("ಬೇಡ"), offer).intent)
    @Test fun hindiNahi() = assertEquals(REJECT, Commands.match(listOf("नहीं"), offer).intent)
    @Test fun okBedaIsConflict() = assertTrue(Commands.match(listOf("ok beda"), offer).conflict)
    @Test fun secondGuessUsed() = assertEquals(ACCEPT, Commands.match(listOf("ex sept", "accept"), offer).intent)
    @Test fun silenceIsNothing() = assertNull(Commands.match(emptyList(), offer).intent)
    @Test fun kannadaDigitsNormalised() = assertEquals("4729", Commands.normalize("೪೭೨೯"))

    @Test fun parsesFareKmPickup() {
        val f = OfferParser.facts("Pickup 600 m · Jayanagar → BTM · 3 km · ₹78")
        assertEquals(78, f.fare)
        assertEquals(3.0, f.km!!, 0.001)
        assertEquals(600, f.pickupMeters)
    }

    @Test fun parsesRsFare() = assertEquals(120, OfferParser.facts("Fare Rs. 120, 5.2 kms").fare)

    @Test fun recognisesOffers() {
        assertTrue(OfferParser.looksLikeOffer("New ride request near you"))
        assertTrue(OfferParser.looksLikeOffer("₹95 · 4 km"))
        assertFalse(OfferParser.looksLikeOffer("Your weekly earnings summary is ready"))
    }

    @Test fun findsAcceptAndRejectButtons() {
        val titles = listOf("Reject", "Accept")
        assertEquals(1, OfferParser.acceptActionIndex(titles))
        assertEquals(0, OfferParser.rejectActionIndex(titles))
        assertEquals(-1, OfferParser.acceptActionIndex(listOf("Book now")))
    }

    @Test fun kannadaPromptHasFareAndQuestion() {
        val (kn, en) = OfferParser.prompt("Rapido", "New ride request", "Pickup 600 m · Jayanagar → BTM · 3 km · ₹78")
        assertTrue(kn.contains("78 ರೂಪಾಯಿ") && kn.endsWith("ಅಕ್ಸೆಪ್ಟಾ, ಬೇಡ್ವಾ?"))
        assertEquals("Rapido. Pickup 600 metres. 3 kilometres, 78 rupees. Accept or no?", en)
    }
}
