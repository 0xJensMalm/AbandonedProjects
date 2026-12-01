document.addEventListener("DOMContentLoaded", function () {
  const asciiArtElement = document.getElementById("asciiArt");
  const generateButton = document.getElementById("generateButton");
  const container = document.querySelector(".art-container");

  if (!asciiArtElement || !container || !generateButton) {
    logError("Required element(s) not found!");
    return;
  }

  const fontName = "CustomFont";
  const forestPattern = [
    { char: "g", weight: 5 },
    { char: "b", weight: 5 },
    { char: "i", weight: 5 },
    { char: "b", weight: 5 },
    { char: "i", weight: 1 },
    { char: "1", weight: 1 },
    { char: "2", weight: 4 },
    { char: "6", weight: 2 },
    { char: "9", weight: 2 },
  ];

  const forestSystem = generateWeightedChars(forestPattern);
  const charsPerLine = 50;
  const lines = 20;

  loadFonts([
    { name: fontName, url: "url(MEK-dings.otf)" },
    { name: "MEK-Mono", url: "url(MEK-Mono.otf)" },
  ]);

  generateButton.addEventListener("click", () => updateArtAndButtonStyle());
  window.addEventListener("resize", updateArtAndButtonStyle);

  function generateWeightedChars(pattern) {
    return pattern.map((item) => item.char.repeat(item.weight)).join("");
  }

  function loadFonts(fonts) {
    let fontPromises = fonts.map((font) => {
      const fontFace = new FontFace(font.name, font.url);
      return fontFace
        .load()
        .then((loadedFont) => {
          document.fonts.add(loadedFont);
          console.log(`${font.name} font loaded successfully.`);
        })
        .catch((error) => {
          logError(`${font.name} font failed to load:`, error);
        });
    });

    Promise.all(fontPromises).then(() => {
      updateArtAndButtonStyle(); // Call this function once all fonts are loaded
    });
  }

  function updateArtAndButtonStyle() {
    const containerWidth = container.clientWidth;
    const idealCharacterWidth = containerWidth / charsPerLine;
    const fontSize = Math.max(idealCharacterWidth, 8);
    asciiArtElement.style.fontFamily = `${fontName}, monospace`;
    asciiArtElement.style.fontSize = `${fontSize}px`;
    generateButton.style.fontSize = `${fontSize}px`;
    generateArt();
  }

  function generateArt() {
    let artText = "";
    for (let y = 0; y < lines; y++) {
      artText += generateLine(y) + "\n";
    }
    asciiArtElement.textContent = artText;
  }

  function generateLine(lineNumber) {
    if (lineNumber < 5) {
      return Array.from({ length: charsPerLine }, () =>
        "qwer".charAt(Math.floor(Math.random() * "qwer".length))
      ).join("");
    } else if (lineNumber === 5) {
      return "asdf"
        .repeat(Math.ceil(charsPerLine / 4))
        .substring(0, charsPerLine);
    } else {
      return Array.from({ length: charsPerLine }, () =>
        forestSystem.charAt(Math.floor(Math.random() * forestSystem.length))
      ).join("");
    }
  }

  function logError(message, error) {
    console.error(message, error);
  }
});
