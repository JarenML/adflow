import React from 'react';
import { Caption, Scene, Tile, Title, Icon } from '../ui';

/** Example 2D scene: replace it with the ones of the script. */
export const Ejemplo: React.FC = () => (
  <Scene>
    <Title text="Tu escena va aquí" at={4} />
    <div style={{ position: 'absolute', left: 0, right: 0, top: 480, display: 'flex', justifyContent: 'center' }}>
      <Tile icon={Icon.browser} label="Una idea" at={18} />
    </div>
    <Caption text="Una frase corta" at={40} />
  </Scene>
);
