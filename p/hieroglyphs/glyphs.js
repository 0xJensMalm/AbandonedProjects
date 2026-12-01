class SingleCellGlyphs {
  constructor(x, y, cellSize, type) {
    this.x = x;
    this.y = y;
    this.cellSize = cellSize;
    this.type = type; // Determines which glyph to draw
  }

  display() {
    push();
    translate(this.x, this.y);
    noFill();
    stroke(0);
    strokeWeight(2);

    switch (this.type) {
      case 1:
        // Bird symbol, resembling a simplified eagle or falcon
        beginShape();
        vertex(this.cellSize / 4, (this.cellSize * 3) / 4);
        vertex(this.cellSize / 2, this.cellSize / 4);
        vertex((this.cellSize * 3) / 4, (this.cellSize * 3) / 4);
        vertex(this.cellSize / 2, this.cellSize / 2);
        endShape(CLOSE);
        break;
      case 2:
        // Eye symbol, evoking the Eye of Horus
        ellipse(this.cellSize / 2, this.cellSize / 2, this.cellSize / 3);
        line(
          this.cellSize / 2,
          this.cellSize / 2,
          this.cellSize / 2,
          (this.cellSize * 3) / 4
        );
        line(
          this.cellSize / 2,
          this.cellSize / 2,
          this.cellSize / 3,
          (this.cellSize * 2) / 3
        );
        line(
          this.cellSize / 2,
          this.cellSize / 2,
          (this.cellSize * 2) / 3,
          (this.cellSize * 2) / 3
        );
        break;
      case 3:
        // Ankh symbol, representing life
        ellipse(
          this.cellSize / 2,
          this.cellSize / 4,
          this.cellSize / 4,
          this.cellSize / 4
        );
        rect(
          (this.cellSize * 3) / 8,
          this.cellSize / 4,
          this.cellSize / 4,
          this.cellSize / 2
        );
        line(
          (this.cellSize * 3) / 8,
          (this.cellSize * 3) / 4,
          (this.cellSize * 5) / 8,
          (this.cellSize * 3) / 4
        );
        break;
      case 4:
        // Plant symbol, resembling papyrus
        for (let i = 0; i < 3; i++) {
          ellipse(
            this.cellSize / 2,
            this.cellSize / 4 + (i * this.cellSize) / 4,
            this.cellSize / 4,
            this.cellSize / 8
          );
        }
        line(
          this.cellSize / 2,
          this.cellSize / 4,
          this.cellSize / 2,
          this.cellSize
        );
        break;
    }

    pop();
  }
}
