import React from "react";
import { useDEX } from "../context/DEXContext";
import styles from "./Notifications.module.css";

export default function Notifications() {
  const { notifications } = useDEX();
  return (
    <div className={styles.container}>
      {notifications.map((n) => (
        <div key={n.id} className={`${styles.toast} ${styles[n.type]}`}>
          {n.msg}
        </div>
      ))}
    </div>
  );
}
