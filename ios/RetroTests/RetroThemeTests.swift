import XCTest
@testable import Retro

final class RetroThemeTests: XCTestCase {
    func testThemesAreAvailable() {
        XCTAssertEqual(RetroTheme.allCases.count, 2)
        XCTAssertEqual(RetroTheme(rawValue: "japan"), .japan)
        XCTAssertEqual(RetroTheme(rawValue: "gaming"), .gaming)
    }
}
