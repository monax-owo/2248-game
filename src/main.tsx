// エントリポイント: ルーターをマウントするだけ。
// ゲームの起動処理（入力・テーマ・新規ゲーム）はゲーム画面の
// マウント時（ui.tsx の mountGame）に寄せた。
import "./styles.css";
import "./games.css";
import { render } from "@solidjs/web";
import { Router } from "./router.js";

render(
  function () {
    return (
      <Router>
        {function (props) {
          return <>{props.children}</>;
        }}
      </Router>
    );
  },
  document.getElementById("app")!
);
