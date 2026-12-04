export function Backdrop() {
  return <svg className="backdrop" viewBox="0 0 1440 800" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <g fill="none" stroke="#8E86B5" opacity=".25">
      <path d="M0 107 Q187 202 380 60 Q569 166 736 20 Q965 193 1188 63 Q1341 143 1440 92"/>
      <path d="M0 163 Q206 48 393 118 M1060 107 Q1270 212 1440 172"/>
    </g>
    <g fill="#FFC24B">{[[60,133],[137,148],[217,137],[293,111],[449,91],[538,97],[630,72],[805,67],[895,99],[988,112],[1080,98],[1263,95],[1370,109]].map(([x,y]) => <circle key={x} cx={x} cy={y} r="3"/>)}</g>
    <path fill="#221F3D" d="M0 800V610h45v-44h68v81h43V520h92v35h61v-89h52v166h90v-54h55v58h46V528h53v51h82v101h59v-61h55v-87h88v81h53v-30h59v70h62V522h48v-22h42v67h101v-101h72v151h51v-65h63v248z"/>
    <g fill="#9B7BFF" opacity=".38"><path d="M66 585h26v5H66zM183 550h40v6h-40zM328 499h12v61h-12zM569 557h17v6h-17zM819 563h42v6h-42zM1095 548h12v60h-12zM1264 490h40v7h-40zM1391 578h26v8h-26z"/></g>
  </svg>
}
