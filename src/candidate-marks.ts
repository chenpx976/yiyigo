import { analyzeMove, type Go } from "./engine";
import type { Recommendation } from "./kata";
import { coord } from "./position";

// Keep scores independent of the narrator's coordinate cues. Each overlay
// belongs to the intersection button and never handles a tap itself.
export class CandidateMarks {
  private marks: HTMLElement[] = [];
  clear() {
    for (const mark of this.marks) {
      mark.parentElement?.removeAttribute("aria-description");
      mark.remove();
    }
    this.marks = [];
  }
  draw(game: Go, recommendation: Recommendation) {
    this.clear();
    const hits = document.querySelectorAll<HTMLElement>("#board .intersection");
    for (const { point, score } of recommendation.ratings.slice(0, 3)) {
      const hit = hits[point];
      if (!hit || game.board[point] || analyzeMove(game, point).error) continue;
      const mark = document.createElement("span");
      mark.className = "coach-mark candidate";
      mark.dataset.kind = "target";
      mark.dataset.rank = String(this.marks.length);
      mark.dataset.score = String(score);
      mark.dataset.key = coord(point, game.n);
      mark.setAttribute("aria-hidden", "true");
      hit.setAttribute(
        "aria-description",
        "推荐点，" + score + " 分，满分 100 分",
      );
      hit.append(mark);
      this.marks.push(mark);
    }
  }
}
