import XCTest
@testable import Retro

final class CatalogueTests: XCTestCase {
    func testTelephoneSansConsolesPC() {
        let ids = Catalogue.telephone.map(\.id)
        for pc in ["3ds", "switch2", "ps2", "ps3", "ps4", "xbox", "x360"] {
            XCTAssertFalse(ids.contains(pc), "\(pc) ne doit être proposé que sur PC")
        }
        XCTAssertEqual(Set(ids).count, ids.count)
    }

    func testMoteurs() {
        XCTAssertEqual(Catalogue.console("ds")?.coeur, "desmume")
        XCTAssertEqual(Catalogue.console("n64")?.coeur, "mupen64plus_next")
        XCTAssertEqual(Catalogue.console("switch")?.appExterne, "MeloNX")
        XCTAssertEqual(Catalogue.console("psp")?.appExterne, "PPSSPP")
        XCTAssertTrue(Catalogue.console("switch")?.estExterne == true)
    }

    func testExtensions() {
        let ds = Catalogue.console("ds")!
        XCTAssertTrue(ds.accepte(URL(fileURLWithPath: "/tmp/Pokemon Platine.NDS")))
        XCTAssertFalse(ds.accepte(URL(fileURLWithPath: "/tmp/Zelda.xci")))
        XCTAssertTrue(Catalogue.console("switch")!.accepte(URL(fileURLWithPath: "/tmp/Zelda.xci")))
    }

    func testCheminsProteges() {
        XCTAssertNil(RetroSchemeHandler.resoudre("/jeux/../Sauvegardes/x"))
        XCTAssertNil(RetroSchemeHandler.resoudre("/"))
        XCTAssertEqual(RetroSchemeHandler.typeMime(URL(fileURLWithPath: "/a/loader.js")), "text/javascript; charset=utf-8")
    }
}
